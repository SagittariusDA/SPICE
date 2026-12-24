# v1.1 round 4 — keys, keyboard access, 说明, two readability fixes (r4-keys)

Branch `v11-r4-keys`, from master 9e77c78. Items come from the round-3 players and critic
(`fix-out/r3-results/*.txt`): critic G3 G4 G9 G12, desktop F1 F5, phone F1 F8 F16.

Scratch (scripts, logs, master build): `/home/user/spice-stage/v11/fix-out/r4/keys/`.
"Fails on master" below means: the new check was run against a build of master 9e77c78
(`git archive 9e77c78` → `fix-out/r4/keys/master/`, `node build.js`, `SPICE_DIST=…/master/dist/SPICE-MVP.html`).
Logs: `master-keyboard.log`, `master-dialogue.log`, `master-hints-ui.log` in the scratch folder.

## K-1 — Esc right after 回看 / 设置 / 说明 skipped the whole scene

**Before.** `onKey`: Esc with a dialogue on top called `closeDialogue()`, which marks every queued scene as seen.

**Change** (src/ui.js):
- `dialogueEsc(e)` (new, called from `onKey`): the first Esc arms the skip. `dialogue-skip` reads
  「再按一次 Esc 跳过」 (class `armed`) for `SKIP_ARM_MS` = 2000 ms, and a `role="status"` line in the dialogue card
  says the same to screen readers. A second Esc inside that time calls `closeDialogue()`. After 2 s the button
  reads 「跳过」 again (`disarmSkip`).
- Guard: `guardDialogueEsc()` is called by `closeDialogueLog`, `closeSettings` and `closeManual`. For
  `ESC_GUARD_MS` = 400 ms after one of them closed over a dialogue, Esc on the dialogue does nothing (it does not
  even arm). This holds however the panel was closed (Esc, ✕, Space on ✕, backdrop).
- `dialogueNext()` disarms (the player went on reading). A held key (`event.repeat`) counts as one press.
- The 「跳过」 button was one click before and still is, armed or not.
- src/styles/dialogue.css: `.dlg-actions .btn.armed` (amber, one line).

**Tests.** tests/e2e-dialogue.js, section "Esc on a dialogue arms the skip…" (K-1): the reported repro (fresh
save, 开始游戏, line 3, 回看, Esc, Esc 150 ms later → dialogue still on line 3, `save.seen` empty, not armed);
Space on ✕ then Esc; the same double Esc after 设置 and after 说明; one Esc then 3 s → nothing changed; Enter
disarms; key repeat only arms; two Escs within 2 s skip and mark the three scenes; one click on 「跳过」 skips,
also when armed. tests/e2e-keyboard.js repeats the double Esc and the two-Esc skip in the keyboard pass.
On master: "回看, Esc, Esc 150 ms later…" fails with `seen: [prologue, tier:mos:intro, lvl:mos-1:before]`.

**Outside my files.** tests/e2e-transition.js had one check that relied on the old behaviour ("a second Esc
closes that dialogue", after the Esc that ends a transition). I changed that one check to "one more Esc only arms,
the Esc after it closes". The file belongs to no item of mine; it is a 5-line edit that the K-1 behaviour change
requires. See openIssues in the hand-over.

## K-2 — keyboard-only play

a) **Hint card focus** (src/ui.js `onHint`, `revealHint`, `closeHintCard`, new `focusHintCard`, `renderHintCard`):
   when the card opens and after each reveal the focus goes to 「看第 k 条提示」; once every hint is shown, to the
   card itself (`tabindex="-1"`, `aria-label="提示"`; arrow keys scroll it and the next Tab is its ✕).
   `closeHintCard` returns the focus to 「提示」 when the focus was inside the card (Esc, ✕). When the card is
   closed from elsewhere (the 提示 button, a run) the focus is not moved.
b) **网表 box** (`buildNetPanel`): the `keydown` handler that turned Tab into a space is removed. Tab and Shift+Tab
   always leave the box. The parser takes any white space, so nothing is lost. (The simpler of the two options.)
c) **说明 focus** (`openManual(tab, opener)`, `closeManual(noFocus)`): the opener is remembered. Without an explicit
   opener it is the focused button (not one inside an overlay), else 「语法」 for the SPICE tab when it is on
   screen, else the HUD's 说明 button. `closeManual` focuses it; over a dialogue it focuses 「继续」 (as
   `closeSettings` does). No call site outside `openManual` had to change.
d) **设置 during a dialogue** (`trapTab`): while the dialogue is the overlay on top, the tab ring is the dialogue's
   buttons and then the HUD (说明 · 设置 · 声音). The HUD has z-index 76, above the dialogue (75), so it was already
   clickable there; now Tab reaches it. `closeSettings` already returned the focus to 「继续」.

**Tests.** New tests/e2e-keyboard.js (85 checks). Its first part uses no mouse: Tab to 开始游戏, Enter; Enter and
Space read lines; Tab to the gear, 立即 by Space, Esc → focus on 继续; the tab ring of the dialogue; 回看 by
keyboard; double Esc; two Escs skip; Tab to 关闭教程; the hint card (open, reveal all, focus after each, Esc and ✕
return to 提示); the 网表 (Tab leaves, types nothing, Shift+Tab back and out); 语法 → 说明 → Esc → focus on 语法;
typing `V1 A Y DC 0`; 说明 and 设置 from the HUD and the focus after each; Ctrl+Enter → pass card; Enter goes on.
tests/e2e-hints-ui.js: 8 focus checks (open, Esc, ✕, after each reveal). tests/e2e-dialogue.js: the old
"dialogue: the focus never leaves it (3 stops)" check became "Tab goes round 回看 / 跳过 / 继续 and the HUD
buttons, in order, and reaches nothing behind", plus "those HUD buttons are on top of the dialogue overlay".
On master: e2e-keyboard fails at "Tab from 「继续」 reaches the 设置 gear" and loses its way (22 failed);
e2e-hints-ui fails the focus checks; `probe-master-k2.js` (scratch) prints for master
`Tab in 网表 → focus netlist-input | value " "`, `说明 closed → focus BODY` (both openers), and for this branch
`open-manual | ""`, `open-manual`, `nl-help`.

## K-3 — 说明 text (src/ui.js `manualSection`)

- SPICE tab: 「你在画布上连线，网表会跟着变」 (no 「右边的」). Heading 「门电路关」 → 「门电路和半加器关」 (the HA example
  in that section is an adder-tier part).
- 怎么玩: the hint sentence names the real button (「看第 1 条提示」「看第 2 条提示」……); 「最后一条只指方向，不直接给答案」
  is kept word for word. 星级: 「门电路和半加器关」 in both lines (the 半加器 tier uses the gate rules, `TIER_MODES`).
- Other mismatches found by reading it against the game: 目标 said 「左边是输入，右边是期望的输出」 (position words) →
  「每一行是一组输入，和这组输入下期望的输出」; 触屏 said 「窄屏上用顶部的…」 → 「屏幕窄的时候，用「任务 / 电路 / 网表」
  标签切换面板」; 触屏 had no line on deleting → added; there was no keyboard block at all → new 键盘 block (Tab /
  Shift+Tab, Enter or Space, Ctrl+Enter, Esc closes the open panel or the hint card, Esc twice skips a dialogue
  and what the button reads, the 网表 as the keyboard way to build a circuit and Tab leaving it, the canvas keys
  that src/editor.js `_key` has). A closing line says where 文字速度, 回看 and 剧情回顾 are.
- Tests: tests/e2e-keyboard.js "说明 text against the game" (no position word in any of the three tabs, the
  button text compared with the real button, star rules against `SPICE.TIERS`, the keys lines). 7 of them fail on master.

## K-4 — 说明 block order on touch devices

`manualSection('play')`: with `matchMedia('(pointer: coarse)')` the order is 触屏, 鼠标, 键盘; otherwise 鼠标, 键盘,
触屏. Tests: e2e-keyboard.js at 390×844 and 844×390 (touch contexts): 触屏 is first; in portrait it starts in view.
In landscape (390 px high) the 目标 paragraphs fill the first screen, so only the order is checked there.
Fails on master (`["鼠标","触屏"]`).

## K-5 — the armed 「恢复内置文本」 label

src/style.css: `.btn-danger.armed, .btn-danger.armed:hover:not(:disabled), .btn-danger.armed:focus,
.btn-danger.armed:active { background: var(--bad); color: #1a0309; border-color: var(--bad); }`.
Other danger / two-click buttons checked: `.armed` is set only by src/textpack.js on `text-reset`; 「清除进度」
(title) is one click with an undo toast; the fail card's action button is one click. Nothing else to change.
Tests: e2e-dialogue.js "the armed 「恢复内置文本」 can be read (K-5)": imports a text through 设置, then one mouse
click with the pointer left on the button (1440×900) and one tap (390×844 touch); checks `:hover` still matches
and the label's contrast is ≥ 4.5:1.

## K-6 — 回看 panel translucent

src/styles/dialogue.css `.log-card`: `rgba(10,16,34,.98)` → `rgb(10,16,34)`. The 2 % was enough for the bright
dialogue line to show as ghost text, because the 回看 backdrop does not blur (`.dlg .backdrop` has
`backdrop-filter:none`). 剧情回顾, 说明 and 设置 keep `.98`: their backdrops blur what is behind, so no text can be
read through them (looked at shots/dialogue-desktop-story-log.png and shots/keyboard-manual-desktop.png).
Tests: e2e-dialogue.js "the dialogue line does not show through 回看 (K-6)" at 390×844 and 1440×900: the card's
background is opaque, and a screenshot of the card is byte-identical with and without the dialogue box behind it.

## Docs

docs/CONTRACT.md §8 "Keys and focus" rewritten for K-1 and K-2.

## Left

- Building a circuit on the canvas by keyboard alone (placing parts, wiring) is still not possible; the keyboard
  way is the 网表, and 说明 now says so. src/editor.js is not mine.
- The tutorial bubbles do not take the focus when they appear; 「关闭教程」 is reachable by Tab (the keyboard pass does it on
  mos-1). Tutorial bubbles belong to another group.

## Full test set (final build of this branch)

`node build.js`, then, with the machine's load between 7 and 13 (other agents were running):

| suite | result |
|---|---|
| `node --test tests/` | 218 pass, 0 fail |
| tests/e2e.js | 373 passed, 0 failed |
| tests/e2e-dialogue.js | 264 passed, 0 failed (222 at master; the 2 old tab-ring checks of the dialogue replaced by 2, and 42 new) |
| tests/e2e-hints-gate.js | 586 passed, 0 failed |
| tests/e2e-hints-ui.js | 378 passed, 0 failed (370 at master; 8 focus checks added) |
| tests/e2e-keyboard.js (new) | 85 passed, 0 failed |
| tests/e2e-portraits.js | 65 passed, 0 failed |
| tests/e2e-textpack.js | 191 passed, 0 failed |
| tests/e2e-transition.js | 75 passed, 0 failed (the Esc check after a transition is now two checks) |

Timing notes. One earlier run of e2e-hints-ui at load 9.8 failed an old timing check that this work does not
touch ("stalled run: the card comes right after the stall…", 136 ms); the next run, at load 10.4, passed all 378.
The K-5 contrast check first read the colours 400 ms after the click and failed once at load 10 (the button's
.15 s colour transition had not been drawn yet); it now waits until the button has no running transition.

## Repair round

After the verifier's report (K-1, K-3 to K-6 fixed; K-2 partly; new problems N-1 to N-4). Where this section and
the K-2a text above disagree, this section is the current state.

### N-1 / K-2a (major) — a double or held Enter/Space on 「提示」 revealed hints

Cause: `onHint` and `revealHint` moved the focus to `hint-next`, so the next key press, or the key repeat of the
same press, landed on the reveal button. Reveals are saved and cannot be undone (request 4).

src/ui.js, hint card only:
- `focusHintCard(byKey)`: the focus goes to 「看第 k 条提示」 only when the card was opened, or the hint revealed,
  by keyboard (`byKeyboard(e)`: a click event with `detail === 0`). After a mouse click or a tap it goes to the
  card itself (`tabindex="-1"`; Tab then goes to ✕ and to the reveal button, Esc still returns the focus to
  「提示」). So a mouse click on 「提示」 followed by Space or Enter reveals nothing.
- `hintNextKey` (keydown and keyup on the card, for the reveal button only): a repeated keydown never activates
  the button, and for `HINT_KEY_GUARD_MS` = 400 ms after the focus arrived on it Enter and Space do nothing
  (keydown is cancelled; for Space the keyup too, since Space clicks on keyup). The guard starts again after each
  reveal, so holding Enter on the reveal button shows one hint, not all. Mouse clicks and taps are not delayed.
- `onHint(e)`, `revealHint(e)` pass the event on; `renderHintCard` adds the two listeners once.

Tests: tests/e2e-hints-ui.js, 15 new checks in the hint-card section (393 checks now, 378 before): mouse click
then Space and Enter; Enter twice and Space twice 150 ms apart on 「提示」; two more presses inside the guard; held
Enter and held Space (key repeat for about 1.1 s); nothing saved; on mos-4, held Enter on the reveal button shows
exactly one hint, a press right after a reveal shows none, a press after the guard shows the next. Two old focus
checks changed (a mouse click now puts the focus on the card, not on `hint-next`). tests/e2e-keyboard.js: one new
check (an Enter right after the card opened reveals nothing) and 450 ms waits before the reveals (87 checks now).
On a build of the branch before this round (e18d1d1, in fix-out/r4/keys/pre-repair, with the new tests):
e2e-hints-ui stops with 20 failed checks, the first ones being the N-1 checks (`shown: 3` after Enter twice);
e2e-keyboard fails 4. Logs: fix-out/r4/keys/pre-repair-hints-ui.log, pre-repair-keyboard.log. (On master these
inputs reveal nothing, because master never moves the focus; the same checks fail there on the focus they expect.)

### N-2 (nit) — armed 「再按一次 Esc 跳过」 did not fit at 320–360 px

src/styles/dialogue.css: at `max-width:380px`, while the skip is armed the line counter is hidden
(`.dlg-actions:has(.btn.armed) .count`), 「回看」 takes its `margin-left:auto`, and the armed button has 8 px side
padding. Measured: at 320 px 「继续」 ends exactly at the row's edge (289), card not scrolling; 340, 360, 380 the
same; 390 unchanged (counter shown). Looked at fix-out/r4/keys/narrow-320.png: one row, three buttons, no clipping.
Tests: tests/e2e-dialogue.js, 6 new checks (270 now) at 320×568, 360×640, 390×844: nothing overflows, wraps or
overlaps while armed, and after 2 s the button reads 「跳过」 and the counter is back. Before this round: fails at
320 (card overflow 10 px, counter on 3 lines) and at 360 (counter on 2 lines); pre-repair-dialogue.log.

### N-3 (nit) — 「方向键平移」

src/ui.js `manualSection('play')`, 键盘 block: 「方向键平移（选中零件时是移动这个零件），+ 和 − 缩放，0 看全图」.
Test: one check in tests/e2e-keyboard.js; fails before this round.

### N-4 (nit) — e2e-hints-ui run-pacing checks under load: left

Not caused by this branch (the diff does not touch `runInner` or `showResult`), and the tolerances of those checks
are not mine to change (I own only the focus checks of that file). In this round's full run the suite failed 10
pacing checks and none of the others (load 8.2 at its start, 15 when it ended; other agents' suites running); run again alone at load 12.5 it passed
393 / 0. Whoever merges should run it once on a quiet machine.

### Docs

docs/CONTRACT.md §11 "Keys and focus": the hint-card focus rule (keyboard → `hint-next`, pointer → the card), the
400 ms key guard, and the hidden counter on narrow screens.

### Full test set (final build of this round)

`node build.js`; `node --test tests/`: 218 pass, 0 fail. Playwright suites, run one after another while other
agents were running (load at the start of each in brackets):

| suite | full run | reruns |
|---|---|---|
| tests/e2e.js | 373 / 0 (9.2) | |
| tests/e2e-dialogue.js | 270 / 0 (14.1) | |
| tests/e2e-hints-gate.js | 586 / 0 (13.4) | |
| tests/e2e-hints-ui.js | 383 / 10 (8.2 at its start, rising to 15 while it ran): all 10 are run-pacing checks (row gaps on add-3 and gate-7, the 2.0 s limits on gate-8, add-2 and gate-2, the four stalled-run checks) | alone: 393 / 0 (12.5) |
| tests/e2e-keyboard.js | 87 / 0 (15.5) | |
| tests/e2e-portraits.js | 65 / 0 (17.6) | |
| tests/e2e-textpack.js | 188 / 3 (17.0): the three "RV-1 … answered at once" checks, limit 3000 ms, measured 6.4–6.5 s | alone: 190 / 1 (16.4), 190 / 1 (11.7), 188 / 3 (15.1), then 191 / 0 (8.8) |
| tests/e2e-transition.js | 75 / 0 (19.8) | |

The e2e-textpack timing checks are not touched by this work: the build from before this round failed the same
three checks at load 13.3 (3.6–4.5 s; pre-repair-textpack.log). Best and worst for them on this build: pass at
load 8.8, 6.5 s at load 17. Logs: fix-out/r4/keys/repair-full*.log, repair-*-rerun*.log.
