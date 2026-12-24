# v1.2 notes — files: text and portraits come from files only

Owner, 2026-12-24: 「不要让玩家自己在游戏里面能更换文本和立绘。Gemini已经把新文本生成好了，在my-story.json。ChatGPT也把图片生成好了，在art/neon/」.
Commit 1c7643c had already made that text and those six pictures the built-in ones. This work removes every way
to change them inside the game and leaves one route for the owner: files, at build time.

## What the game does now

- Text: only `text/story.zh-CN.json`, inlined by `build.js` as `SPICE.STORY_TEXT`.
- Portraits: only `art/<slot>.<ext>` (slots `delta xiaofu rewop latot title order`), inlined as `SPICE.ART`.
  When a slot has no file, or the browser cannot decode its picture, the drawing of `src/portraits.js` shows
  (for the rest of the visit; nothing is stored about it).
- `art/mirror.txt` (new) lists the slots to show mirrored, inlined as `SPICE.ART_FLIP`. It replaces the 镜像 button.
  It ships with `delta`: ChatGPT drew Δ's portrait facing left, and Δ speaks from the left of the dialogue box,
  so unmirrored he looked away from his own words. The title picture is a separate slot and is not mirrored.
- At start (`UI.start()`), `SPICE.TextPack.dropStored()` and `SPICE.ArtPack.dropStored()` remove what a v1.1
  game stored: `localStorage` `spice.text.v1`, `spice.art.v1`, `spice.art.probe` and `sessionStorage`
  `spice.text.notice`. No message. `spice.save.v1` is not touched. Nothing reads those records any more.
- 设置 holds 文字速度, 声音 and 剧情回顾. 说明 no longer mentions importing pictures.

## What was removed

- 设置 → 剧情文本: 导入文本, 粘贴文本 (the text box, 检查, 应用), 导出文本, 导出改写提示词, 恢复内置文本, the notice after a reload.
- 设置 → 立绘: 导入图片 (the list, slot choice, shrinking to fit the storage), 镜像, 恢复内置 / 恢复全部内置, 导出改绘提示词,
  导出参考图 (.zip).
- Code: in `src/artpack.js` the stored record, set / setMany / setFlip / clear / clearAll, the canvas import and
  resize, the zip writer, the standalone-SVG export, the prompt and readme texts, `mountSettings` (952 → about
  200 lines). In `src/textpack.js` the stored override, export, prompt, notice and `mountSettings`;
  `SPICE.resolveStoryText` is gone and `src/story.js` reads `SPICE.STORY_TEXT` directly.
  `src/styles/textpack.css` is deleted; the 设置 → 立绘 block of `src/styles/artpack.css` is deleted.
- Build: the two prompts (`SPICE.STORY_PROMPT`, `SPICE.ART_PROMPT`) are no longer inlined; only the removed
  buttons used them. The prompt files stay in `text/` and `art/` for the owner.
- `art/samples/` (a second set of pictures, only there to try the import). `art/reference/` stays: the art
  prompt sends it along to a model that writes SVG.
- Docs: `docs/NOTES-v11-textpack.md` and `docs/NOTES-v11-art-pack.md` (they described the import). The other
  v1.1 notes that mention it carry a one-line v1.2 note under their title.

Kept, because `build.js` and `tools/check-text.js` use it: `SPICE.TextPack` validate / merge / combine /
parseLoose / decodeBytes / summarize / the copy count and its warnings; `SPICE.ArtPack` slotOf / sniff /
resolve / the fallback (`pictureFailed`, `onDead`, `watchPictures`) / the markup.

## The owner's route

- Text: hand `text/PROMPT-rewrite-story.md` and `text/story.zh-CN.json` to a model; save its answer as a file;
  `node tools/check-text.js answer.json` (or `--merge` for a three-part answer) checks it and, with `--merge`,
  writes `text/story.zh-CN.json`; `node build.js`. Steps in `text/README.md`.
- Pictures: hand `art/PROMPT-portraits.md` to a model; put what it draws in `art/` as `<slot>.png|webp|jpg|svg`;
  add the slot to `art/mirror.txt` if the figure faces the wrong way; `node build.js`. Steps in `art/README.md`.

## The rewrite prompt and the new text

`text/PROMPT-rewrite-story.md` quoted and counted the v1.1 text. It now quotes and counts the built-in text
(Gemini's): parts 69 / 91 / 47 lines, copy limits 21 / 27 / 14, 序章 19 → at most 20, and new example lines.
Its rules are unchanged: Δ is a robot, gate-4's answer stays out of the dialogue, and the pointer at the end of
gate-3, 「它还有另一种写法，下一关就用得上。」, which the new text keeps word for word. The lists of v1.1 lines that
"sound like AI" now read as lines that were removed and must not come back; `tests/prompt.test.js` checks that
none of them is in the story.

## Tests

- Unit (`node --test tests/`): the 11 tests that failed at 1c7643c pinned v1.1 lines or counts. Each was
  updated to pin the new text or the new behaviour (list in the hand-back report); none was loosened.
  `tests/fixtures/textpack/story-v1.1.zh-CN.json` (new) is the v1.1 text: the recorded model answers were
  written from it, so their copy counts are measured against it.
- `tests/e2e-artpack.js`, rewritten: the six shipped pictures in the dialogue, 任务 panel and title at 1440×900,
  390×844 and 844×390; Δ mirrored; Rewop's and Latot's effects; a stored v1.1 record ignored and removed; a
  picture that cannot be decoded → the drawing for the whole scene; a build with no art; reduced motion.
- `tests/e2e-textpack.js`, rewritten: every line the player reads in 序章, the tier opening, mos-1, gate-3 and
  add-2 is the file's line; 剧情回顾; a stored v1.1 override ignored and removed; no import, export or prompt in
  the page; the longest line on a phone.
- `tests/e2e-portraits.js` builds its own page with an empty art folder: the drawings are the fallback now and
  are checked as that.
- `tests/e2e-dialogue.js`: the checks of the 粘贴文本 box (CR-5, one focus-trap pass) and of the armed
  「恢复内置文本」 button (K-5) are removed with those controls. The text-layout test (K-X2) puts its test prologue
  into `SPICE.STORY` instead of the browser storage. K-X3 counts a portrait build whether it is a picture or a
  drawing.
- `tests/e2e.js`: the 任务 icon of a client who is not a character is the picture `art/order.webp` (was: an SVG).

## Portraits as shipped (looked at in the browser)

All six are transparent WebP (1024×1024; title 1024×1280). Dialogue box 168 px on a desktop, 96 px on a phone,
fitted inside and standing on the bottom edge: nothing is cropped. On a phone the portrait sits above the
card. Rewop's scan lines, corner marks and REC dot and Latot's green tint and scan lines follow the outline of
the figure (no solid rectangle behind a transparent picture). Two things were changed: Δ is mirrored (above),
and Latot's scan lines in the 56 px 任务 face are at 55 % so the face stays readable.

Start-up from `file://` (headless Chromium, median of 7, machine load about 2.4 on 4 CPUs): title screen with
the picture decoded after about 0.23 s (2535 KiB page); the same page built without pictures (750 KiB) takes
about 0.14 s.

## Left for others

- `docs/CONTRACT.md` §13 (side levels, another branch) still says a v1.1 pack "still imports": there is no import.
- The title screen footer reads 「试玩版 v1.1 … 共 16 关」.
