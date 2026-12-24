# v1.1 — dialogue agent: 设置 (文字速度)、回看、剧情回顾

Player feedback: 「剧情对话文本应该能有办法可以回顾一下；文本显示的速度应该能够在设定里调整」.

## What changed

**Settings overlay** (`openSettings` / `closeSettings`, src/ui.js)
- HUD: a gear button `open-settings` (aria-label 设置) between 说明 and 声音, on every screen and reachable during a
  dialogue. The HUD is now three buttons, so `--hud-w` is 164 px (142 px under 820 px, where the HUD buttons are
  40 px). It is overridden in `src/styles/dialogue.css`, not edited in style.css.
- Overlay `settings` (role dialog; ✕ `settings-close`, Esc, backdrop tap; focus returns to the gear).
  - 文字速度: `text-speed-slow|normal|fast|instant` (慢 / 中 / 快 / 立即, aria-pressed) and a preview line
    `text-speed-preview` that re-types at the chosen speed. The preview is a real Δ line from the active text pack
    (「兵力不足，士气尚可。」 when the pack still has it, otherwise the first short Δ line).
  - 声音: a switch `settings-sound` (role switch) that calls the same `toggleMute` as the HUD button; `updateMute`
    updates both.
  - 剧情回顾: a button `settings-story-log` (not shown while a dialogue is on screen: a replay would cut that scene short).
  - 剧情文本: `<section data-testid="settings-text">` with an empty body `div.set-textpack-body`, passed to
    `SPICE.TextPack.mountSettings(el, { toast, reload })` when that exists; hidden otherwise (and if the call throws).
- `save.settings.textSpeed` ∈ `slow|normal|fast|instant`, default `normal`; an unknown stored value becomes `normal`.
  清除进度 keeps it (and its 撤销 restores everything as before).

**Dialogue player**
- Timing: `typeDelay(ch)` = (150 ms after `，。！？…；：,.!?`, else 26 ms) × 1.8 / 1 / 0.45; `instant` (and `?fast=1`,
  reduced motion) shows the whole line with no typing sound. The speed is read on every character, so changing it in
  the settings while a line is typing takes effect at once. A click while typing still completes the line.
- 「回看」 `dialogue-log` beside 跳过 / 继续 opens `dialogue-log-panel` over the dialogue box: this scene's lines up to
  the current one, newest at the bottom and scrolled into view, the current one marked. It closes with ✕
  (`dialogue-log-close`), Esc (which closes only the panel) or a tap outside. While it is open `dialogueNext` does
  nothing, so clicks, Enter and Space cannot advance; opening it while a line is typing completes that line first.
- `playDialogue(segments, { replay: true })`: plays whatever the seen flags and `?nostory=1` say and marks nothing.

**剧情回顾** (`openStoryLog`, `storyScenes`, `replayScene`)
- Button `open-story-log` in the level-select header; overlay `story-log` (✕ `story-log-close`, Esc, backdrop).
- Lists the scenes with `save.seen[key]`, in story order: 序章, then per tier 开场, each level's 开场 / 过关
  (「门电路 03 · 或门 · 开场」), 收尾, and 尾声. Unseen scenes are absent; with none, an empty state (`story-log-empty`).
- Each scene (`story-scene-<key>`) expands to its lines and a 「重播」 button (`story-replay-<key>`). During a replay
  the log is hidden, then comes back with focus on 重播. No level starts and the save is untouched.

**Other small edits in shared code**: `onKey` (Esc order: settings → story log → manual → 回看 → dialogue; Enter/Space
do not advance behind a panel), `modalOpen`, `closeAllOverlays`, two icons (`gear`, `scroll`), and
`debug.state()` gained `settings`, `storyLog`, `dialogue.typing`, `dialogue.log`. The gear and the sound switch are
kept in `S.gearBtn` / `S.soundSwitch` because `S.ref` is rebuilt on every level.

## How to try it
`node build.js`, open `dist/SPICE-MVP.html` (without `?fast=1`, which forces instant text). Gear → 文字速度. Start the
game, press 回看 a few lines in. Back on 选择关卡 → 剧情回顾 → open a scene → 重播.

## Tested
- `node --test tests/`: 136 pass.
- `node tests/e2e.js`: 326 checks pass (unchanged file).
- `node tests/e2e-dialogue.js` (new): 123 checks pass — desktop 1440×900 with mouse and keyboard, phone 390×844 and
  844×390 with taps. Measured on the first line (27 characters): 慢 ≈ 1.6 s, 快 ≈ 0.4 s.
- Screenshots `shots/dialogue-*.png` checked by eye (settings, 回看, story log; desktop, phone portrait and landscape).

## Known issues / notes for the merge
- No focus trap in the new overlays (the manual has none either): Tab can reach buttons behind the backdrop.
- 回看 covers one dialogue run. Scenes that play back to back (序章 + 晶体管开场 + 第一关开场) are one run, so 回看
  spans all three; the story log shows them as three scenes.
- The 剧情文本 section could only be tested hidden: src/textpack.js does not exist in this worktree.
- If another branch also changes `--hud-w` or the `.hud` row, keep the three-button values from dialogue.css.
- CONTRACT §8's save shape line does not mention `settings.textSpeed` (§11 does); I left the contract untouched.
