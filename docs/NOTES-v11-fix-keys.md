# v1.1 review fixes: keyboard, overlays, dialogue, level transition (fix-keys)

Branch `v11-fix-keys`, from master 49c5ec3. Files changed: `src/transition.js`, `src/ui.js`, `src/styles/dialogue.css`,
`tests/e2e-dialogue.js`, `tests/e2e-transition.js`, `docs/CONTRACT.md` (§11), this file.

Every item below has a check in the matching suite. The new checks in `tests/e2e-transition.js` were also run against
a build of master: 10 of them fail there (DP-1 ×2, Ctrl+Enter ×2, canvas size ×2, shadowBlur ×4), so they do test the fixes.

## Review items

| Item | What changed | Check |
|---|---|---|
| **DP-1** (major) Esc on the transition also closed the next level's opening dialogue | `src/transition.js` `play()` → `onKey`: on Escape `preventDefault()` + `stopImmediatePropagation()` before `end()`. The key press that ends the scene is used up, so ui.js `onKey` never sees it. | e2e-transition §5: mos-1 → mos-2 and gate-2 → gate-3 with a real key press, story on: after Esc the opening dialogue is on line 1 and `save.seen['lvl:<next>:before']` is still false; a second Esc closes it. |
| **CR-1** Ctrl+Enter ran the tests behind 设置 / 剧情回顾 | `src/ui.js` `onKey`: the Ctrl/⌘+Enter branch now asks `!modalOpen() && !transitionActive()` (new helper `transitionActive`). | e2e-dialogue "Ctrl+Enter: no run behind 设置 or 剧情回顾": no run, no result card 2.6 s later; with nothing open the shortcut still runs. |
| **ROB-3** Ctrl+Enter during the transition (the onKey part) | Same condition as CR-1. fix-board adds the guard in `doRun`. | e2e-transition §5: `running` false and `lastResult` null during the scene, no failure panel afterwards, and the shortcut works again after the scene. |
| **CR-2** Space / Enter after closing 回看 or 设置 with the mouse reopened the panel | `closeDialogueLog`: the focus goes to 「继续」 (`D.next`), not to 「回看」. `closeSettings`: with a dialogue open the focus goes to 「继续」 (or to the ✕ of 回看 when that is open), otherwise to the gear as before. | e2e-dialogue "Space / Enter after closing…": focus is `dialogue-next` in both cases, Space and Enter advance the line, neither panel reopens; with no dialogue the gear gets the focus. |
| **CR-5** Esc in the 粘贴文本 box closed 设置 and lost the text | `onKey`, Escape branch: when the focus is in an editable `<textarea>` inside 设置, the first Esc only blurs it; the second closes 设置. Esc with `isComposing` is ignored. | e2e-dialogue "Esc in the 粘贴文本 box": 设置 open, text kept, focus out of the box; second Esc closes. |
| **DP-5** A reload on the result card lost the after-dialogue | New `passedSegs(level, next)` (the scenes after a passed level; `proceedAfterPass` uses it too). `enterLevel` story block: with `opts.fromStart`, the previous level's segments are queued before the opening when that level is in `save.done` (`playDialogue` drops seen keys). New `playMissedEnding()`, called from `onStart` when every level is passed: plays the unseen ending over the level list. | e2e-dialogue "继续游戏 plays the after-scene…": mos-1 passed and not seen → the scene is mos-1's after-dialogue then mos-2's opening, both marked seen, 剧情回顾 lists `lvl:mos-1:after`; all levels passed with the ending unseen → it plays once, the next 继续游戏 shows no dialogue. |
| **phone-play-4** 「Latot la Noitcif」 cut in 回看 / 剧情回顾 (desktop too) | `logLineEl` adds class `wide-who` when the name is wider than the 4.2em column (CJK counted 1, other characters 0.55); `dialogue.css`: from 820 px on such a name takes a row of its own above the text, in line with the text column. Narrow screens were already fine (inline name). | e2e-dialogue K-X2 sections: no `.who` is cut in 回看 and 剧情回顾 at 390, 360, 1440 and 900 px; at 1440 the name sits above its text and the text starts where the other lines start. Screenshot `shots/dialogue-desktop-review-long-name.png`. Also 844×390 by script (below). |
| **phone-play-2 / ROB-2** → **K-X4** | See below. | |

## Items from the review notes

### K-X1 focus trap
`src/ui.js`: `topOverlay()` (设置 → 剧情回顾 → 说明 → 回看 → dialogue → result card, the order Esc uses), `focusables(root)`,
`trapTab(e)`, called first in `onKey`. Tab and Shift+Tab are always handled by the game while an overlay is open: the
focus moves to the next / previous stop inside the overlay on top and wraps around; from outside (or from the page
body) it goes to the first / last stop. With no overlay open Tab is left to the browser.
Check: e2e-dialogue "Tab / Shift+Tab stay inside…": dialogue, 回看, 设置 (over both), 设置 with the paste box, 说明,
the result card and 剧情回顾 with one scene open; n + 2 presses each way; the focus never leaves, every stop is reached
in order.

### K-X2 dialogue line breaks
- `showDialogueLine`: the line is put into `.dlg-text` whole, one `<span>` per character (`splitChars`: graphemes); the
  characters not typed yet have class `off` (`visibility:hidden`). A tick only removes that class, so nothing is laid out
  again while a line is typed. The caret is absolutely positioned by `placeCaret` and is the last child: between two
  letters even a zero-width box parts their kerning (measured: 0.1–0.2 px shift), and moving spans between two wrappers
  made `text-wrap:pretty` choose other rows when the last character arrived. `finishTyping` shows all characters.
- `.dlg-text` is `aria-hidden`; the new `.dlg-live` (`aria-live="polite"`, off screen) gets each line once, whole. Before,
  the live region changed on every character.
- `lastRowShort(el)` / `fitLastRow(box, textEl)`: when the text runs over 2+ rows and the last row holds fewer than 3
  characters (punctuation and spaces not counted), `--orph` = 1…6 narrows the box by that many characters
  (`dialogue.css`: `padding-right`, half on each side for centred narrator text) until the row holds 3; if 6 do not help
  the line is left alone. `text-wrap:pretty` is set as well, but Chromium's does little for these lines, so the JS part
  does the work in the dialogue box. Refit when the card's width changes (`watchWidth`, a ResizeObserver).
- Transcripts: `fitLogLines(root)` after 回看 opens, when a scene of 剧情回顾 is opened, and on a width change.
- Text speeds, 立即, click-to-complete and switching to 立即 mid-line go through the same `tick` / `finishTyping` as
  before; the old typing checks pass unchanged apart from how the test reads the visible text (`shownText`).

Acceptance, `fix-out/keys/orphans.js` (each scene opened in 剧情回顾 and replayed in the real dialogue box; rows counted
with a Range per character like `prompt-test2/tools/phone-rows.js`; every typing step compared with the full layout):

| Viewport | Text | Lines | Orphans (dialogue / transcript) | Narrowed by JS (dialogue / transcript) | Characters moved while typing |
|---|---|---|---|---|---|
| 390×844 phone | built-in / model A / model B | 189 / 194 / 258 | 0 / 0 | 0, 26, 34 / 0, 1, 1 | 0 |
| 360×780 phone | built-in / model A / model B | 189 / 194 / 258 | 0 / 0 | 2, 33, 49 / 1, 1, 0 | 0 |
| 1440×900 | built-in / model A / model B | 189 / 194 / 258 | 0 / 0 | 0 / 0 | 0 |
| 844×390 phone (extra) | built-in / model A / model B | 189 / 194 / 258 | 0 / 0 | 6, 2, 3 / 0 | not run |

Suite: e2e-dialogue "no 1–2 characters alone on a last row…" at 390×844, 360×780, 1440×900 and 900×700 with a text
pack whose prologue has every line length from 14 to 44 characters: no orphan in the dialogue box, 回看 and 剧情回顾; the
fallback is shown to be needed (removing `--orph` brings the orphan back); characters keep their place from the first
typed character to the complete line; the aria-live text is the whole line; still no orphan after a resize.

### K-X3 portraits
`showDialogueLine`: `portrait(who)` is called once per speaker per scene (`D.faces`), the nodes are put back when that
speaker talks again, and nothing is rebuilt while the same speaker goes on. The `talk` class is set and removed as before.
Check: e2e-dialogue "portraits are built once per speaker": the 18-line opening builds 3 portraits (was 2 calls per
line), the same SVG node comes back, the talk animation runs while a line is typed and stops when it is complete.

### K-X4 transition cost
`src/transition.js`:
- `MAX_PIXELS = 2e6` caps the canvas backing store (was 4.2 MP): 390×844 at DPR 3 → 2.00 MP (scale 2.46), 1440×900 at
  DPR 2 → 2.00 MP (scale 1.24). DPR 1 and 390×844 at DPR 2 are unchanged.
- No frame sets `shadowBlur`. `bodyGlowSprite` and `lineGlowSprites` (5 corner radii) are 9-slice sprites blurred once
  in `play()`, drawn by `drawNine` in device pixels; the glyph's glow is two sprites (`iconGlowSprite`, blur 16 and 6,
  cross-faded on the way down), made once when the glyph image has loaded.
- Same look: frames frozen at 13 times in the old and the new build and compared pixel by pixel
  (`fix-out/keys/trcmp.js`, `trcmp2.js`). From t = 600 ms on at most 0–18 of 1.3 M pixels differ by more than 24 levels;
  earlier frames differ only where the live board under the overlay animates (wire dots), plus a faint line at the chip's
  corners (largest mean difference 0.1 level).
- Measured with `fix-out/keys/perf.js`, gate-1 → gate-2, best of 3, load average 4.4–4.9 (other agents were running):
  390×844 DPR 3 at 4× throttle 27 → 30 frames; 1440×900 DPR 2 at 4× 9 → 11 frames; 390×844 DPR 3 at 1× 57 → 62 frames
  (worst frame 100 → 67 ms). The gain in this harness is small: as the verifiers said, software rasterisation of the
  page is the limit there. The first frame (mip chain + sprites) still takes about 300 ms at 4×.
Check: e2e-transition §6 at 390×844 DPR 3 and 1440×900 DPR 2: backing store ≤ 2.05 MP, zero `shadowBlur` sets on the
overlay canvas, 2–12 sprite blurs, glow pixels present.

## Docs
`docs/CONTRACT.md` §11: new bullets "Dialogue text", "Missed scenes", "Keys and focus"; the long-name row under
"Dialogue review"; Esc, the 2 MP cap and the sprites under "Level transition". The in-game manual does not describe any
of this, so it is unchanged.

## Left, and why
- `src/style.css` line 21–22 has a comment saying `text-wrap:pretty` is not used on `.dlg-text` because the text is
  typed letter by letter. That is no longer true (the line is laid out once). The file is not in this group; only the
  comment is stale.
- The text-speed preview in 设置 still types by replacing its text; it is one short line with a fixed width.
- The transition's first-frame cost and frame pacing on a real phone were not measured (no device).
- `onStart` got one changed line (`playMissedEnding()`); it sits right under `showTitle`, which fix-board owns, so
  check that spot when the branches are merged.
- A player who passes a level and leaves by 「关卡」 instead of 「下一关」 now also gets that after-scene on the next
  「继续游戏」. Entering the next level from the level list still does not play it.

## Tests
`node build.js`, then `node --test tests/` and all seven browser suites; counts are in the commit message of the last
commit and in the final report.
