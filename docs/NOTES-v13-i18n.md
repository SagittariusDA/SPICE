# v1.3 — languages (branch v13-i18n)

The contract is docs/CONTRACT.md §14; the owner's steps are text/i18n/README.md (Chinese). This file is what
the next programmer needs beyond those two.

## What was built

- `src/i18n.js` (`SPICE.I18N`) and `src/i18n/zh-CN.js` (the table of the interface's Chinese strings, about 330 keys).
  ui.js, editor.js and logic.js hold no Chinese text any more; they ask `tx(key, params)` / `T(key, params)`.
- Level, story and part texts stay where they were. `I18N.entries()` gives each one a key from the game's data, and
  `I18N.localize()` writes the language into that data in place, so no screen had to learn about languages.
- `text/i18n/<lang>.json` is a language: translations by key, each key with a mark of the Chinese text it translates.
  None is shipped. `tools/i18n.js` exports the Chinese (1057 strings, 29,439 characters; 5 parts of about 45 KB),
  checks an answer, merges it into the language's file, reports the state of every language.
- The build checks and inlines every language file; errors stop it, warnings do not.
- 设置 → 语言: a list of native names; the switch rebuilds the screen where it stands (no reload).
- `src/styles/i18n.css`: system font stacks per script, line breaking, the few boxes that had to grow.
- `text/i18n/PROMPT-translate.md`: the prompt for the translating model (in Chinese).
- Tests: `tests/i18n.test.js` (25), `tests/e2e-i18n.js`, sample `tests/fixtures/i18n/en.json`.

## Decisions worth knowing

- **Marks, not versions.** `key#<6 hex of sha1(zh)>`. A translation whose mark is not the current one is not shown
  (Chinese is), so a reworded Chinese line can never sit under an old translation. Keys without a mark are trusted:
  that is for files written by hand (the test sample) — the tool always writes marks.
- **List keys move by mark.** `story.<scene>.<n>`, hints and tutorial steps are numbered; inserting a line shifts
  the numbers. The checker moves a translation to the sibling index whose Chinese has its mark, so only the new
  line needs translating.
- **In place.** `LEVELS[i].title` and the others are overwritten with the language. Anything that compares a data
  text with Chinese must go through `I18N.zh(key)`; ui.js does for a level's client → character (`zhClient`).
  Under Node nothing calls `setLang`, so every existing unit test sees Chinese.
- **`{cn}`.** Chinese counts in words (两个输出). `logic.counted` is the one string that has it; other languages
  write `{n}`, and the runtime gives the digit for `{cn}` too when the language is not Chinese (the pseudo
  language found this: 两 showed in a Latin sentence).
- **A fallback is formatted as Chinese**, whatever the language (plural rules, `{cn}`).
- **The language is not in the save.** `spice.lang.v1` is its own key: 清除进度 keeps it, and a save moved between
  builds does not carry a language the other build may lack. A stored language the build lacks shows Chinese and
  stays stored.
- **The first start is not stored.** The browser's language (or `?lang=`) picks for the page; only the list of 设置
  stores. A player whose browser changes language follows it until they choose.
- **zh-TW/HK/Hant never fall to English**: Traditional readers get the 繁體 file, else Simplified Chinese.
- **Errors vs warnings in the checker.** An error is what would show wrong text or break the puzzle (a lost
  placeholder; a lost signal name in a goal, hint, tutorial step, part tip or logic message). Everything about
  style, length and consistency is a warning: the owner decides, the build goes on.
- **Version label** is still v1.2 (`VERSION` in ui.js): the integration decides the number.

## The pseudo language and what it found

`?lang=xx-pseudo`: each Chinese character becomes 5 / 4 / 3 accented Latin letters (labels of ≤2 / ≤5 / more
characters), so a two-character button is ten letters wide — German and Russian buttons are like that.
`tests/e2e-i18n.js` walks about 45 screens at 1440×900, 390×844 and 844×390 and fails on Chinese left on screen
(text, aria-label, title, placeholder, field values, the page title, the 关底 mark) and on text that is cut off
without an ellipsis, a label wider than its button, or text outside the window.

Fixed on the way:

- 两 in a netlist error (`{cn}`, above);
- 关底 was CSS `content`: now `var(--t-boss)` set by `applyDocLang()`;
- buttons: labels wrap to a second row outside Chinese (toolbar, result card, dialogue, end card);
- result card on a phone: the two buttons shared one row and ran over each other;
- dialogue: 「6 / 19」 broke into three rows next to longer buttons;
- title screen on a phone: the foot line lay on the 选择关卡 button once it was three rows long;
- level list: a side level's tag ran under its stars; its name now takes two rows;
- phone toolbar: the hint button lost its count when the run label grew.

Left as it is (all are decisions of the Chinese layout that still read):

- one-line summaries end in an ellipsis: the crumb above a level's name on a phone, the folded fail banner on a
  phone on its side, the 「下面还有」 cue of the result card, a side level's name after two rows;
- 游戏说明's three tabs scroll sideways on a 390 px phone (the third is half visible until scrolled);
- the netlist panel's title takes two or three rows on a phone;
- Thai has no spaces between words: lines break where the browser's dictionary says (Chromium and Safari have
  one; an old WebView may break anywhere);
- right-to-left scripts are not laid out; no font is shipped (an old system without Thai or Devanagari shows boxes).

A real language will still need a look by someone who reads it: the pseudo language proves the boxes, not the words.

## For whoever adds text

1. Interface: a key in `src/i18n/zh-CN.js`, `tx('key', { … })` in the code. One key per sentence; never glue
   translated pieces together (word order differs).
2. If the place is narrow, add a `MAX` entry in `tools/i18n-context.js`; if the string has placeholders or is half
   a sentence, add a `NOTES` entry. Both end up next to the string in the exported file.
3. `node tools/i18n.js export`, commit the regenerated `text/i18n/source.zh-CN.json` and `parts/`
   (a unit test fails otherwise).
4. Level and story text: edit where it lives, then step 3. Content fixes that land on another branch only need
   step 3 again after the merge — the generated files are the one place merges will conflict; regenerate, do not
   hand-merge.

## Files touched outside the new ones

`src/ui.js` (every string → key; `mountLevel` split out of `enterLevel`; `setLanguage`, `relocalizeLevel`,
`applyDocLang`, `rich()`; 设置's 语言 section; debug `setLanguage`, `state().lang`), `src/logic.js` (messages → keys),
`src/editor.js` (8 strings), `build.js` (load order, `i18nPacks`), `src/style.css` (关底), `src/styles/side.css`
(the tag may shrink), `src/index.html` (noscript in two languages), `tests/artpack.test.js`, `tests/side.test.js`,
`tests/logic.test.js` (their copies of the tree include tools/; the plain-script test loads the i18n files first),
`text/README.md`, `docs/CONTRACT.md` (§0, §8, §9, new §14), `.gitignore` (`text/i18n/todo/`).
