# v1.5 notes: story slots and tier plumbing (E7, E8)

Branch `v15-text`, from `v15-design` c00cb4e. Items E7 and E8 of `docs/DESIGN-v15-seq.md`.
No story text was written: every narrative slot of the new tier is empty and listed as 待补.
No seq level file and no engine change is on this branch.

## What is done

### E7: story slots

- `text/story.zh-CN.json`
  - `tiers.seq`: name 时序与存储器, era, blurb written; `intro: []`, `outro: []`.
  - `levels.seq-1` … `seq-7`: `client: ""`, `brief: ""`, `before: []`, `after: []`, `fact` written
    (copied from `tools/design-v15/levels-v15.js`).
  - The five lines of the old epilogue are now the last five lines of `tiers.alu.outro` (moved whole, not reworded).
  - `epilogue` is one narrator line: 「未完待续 · 下一层级：CANCER」.
- `src/textpack.js`
  - `validate` returns `{errors, warnings, todo}`. An empty slot of the built-in text is a `todo` entry
    (30 today: 2 for the tier, 4 × 7 for the levels), never an error or a warning.
  - A pack that empties a slot the built-in text has filled gets a warning.
  - Text for a main level that has no level file yet is accepted without a warning when all four slots are empty
    (so this branch and the integrated build both give 0 warnings).
  - `LAST_EPILOGUE_LINE`, `todoGroups(todo)`, `TODO` are exported. An empty prologue or epilogue is still an error.
- `tools/check-text.js`: the report line ends with 「30 处待补」 and the list is grouped per tier and level; exit code 0.
  After `--merge` it says how many slots are left.
- `build.js`: one `note:` line with the number of empty slots (not with `quiet`).
- `src/ui.js`
  - Empty brief: the info panel shows the goal. Empty client: the client line is not rendered.
  - Save migration: `seen.epilogue` is dropped when the last main level is not passed, unless a non-empty intro of the
    last tier has been seen. A v1.4 save that ended on 运算器 therefore plays on into the new tier and sees the new
    ending after its last level; a save that already passed everything keeps its flag.
- `src/i18n/zh-CN.js`: `ui.select.ending`, `ui.end.next` say CANCER; the title footer takes its tier names from the
  tiers that have levels (`{tiers}`); the manual says 「门电路和以后各层级的关」.
- `text/PROMPT-rewrite-story.md`, `text/README.md`: new section 「待补的空位」; counts and tier lists updated.
- `docs/CONTRACT.md`: v1.5 paragraph, story slots, `todo`, the ending and old saves.

### E8: tier plumbing

- `seq` in `TIER_KEYS`, `LEVEL_PREFIXES`, `PART_OF_TIER` (part 4, cap 0 for now), `TIER_MODES` (`gate`), `TIER_NAMES`.
- `VERSION` 1.5.0.
- `tests/levels.test.js`: the sequence rule replaces the 2^n rule for levels with `sequence`:
  at most 32 steps, every clock 0 at power-on, a step that changes a clock changes nothing else, every step changes
  at least one input. It is checked on the real levels (none here) and on the design data
  (`tools/design-v15/levels-v15.js`, loaded in the test, plus broken variants that must be rejected).
- Test lists that name tiers or main levels take `seq` when `src/levels/seq-1.js` exists
  (levels, side, side-alu, artpack, prompt, textpack; e2e.js, e2e-hints-gate, e2e-keyboard, e2e-v13-ui).
- New: `tests/e2e-v15-slots.js` with `tests/fixtures/seq-slots/seq-stand-ins.js` (seven one-gate stand-in levels,
  used only through `build({extraLevelDirs})`, written to `dist/SPICE-seq-slots.html`). It plays
  运算器收尾 → seq-1 → seq-2 and seq-7 → ending at both sizes, with every slot empty, and checks the migrations.
  Once the real seq levels are in `src/levels` it uses the normal build.

## Decisions

1. **A pack that empties a filled scene.** The design says "warning". `merge` has never replaced a scene with `[]`
   and still does not, so the warning says that: the original scene is kept. An emptied `client` or `brief` is
   written as empty and the warning says the game will skip it. Nothing of the owner's text can be deleted by a pack.
2. **Empty brief.** The brief paragraph stays in the page and shows the goal (the goal box below shows it too).
   Removing the paragraph would break the selectors other suites use. *(Changed when the tier was put together: with
   client and brief both empty the block is left out; the 步骤表 needs the room, and the goal stood there twice.)*
3. **End card.** `.end-line` got `text-wrap:balance`. With 30 main levels and a two-digit count of missing stars the
   line 「30 关全部通过，其中 20 关三星。还差 10 颗星，随时可以回去再优化。」 left 「优化。」 alone on the last row at
   1440×900. The 23-level build passed only because its test state had a one-digit count.
4. **Hint-steps exception list.** No change was needed.
5. **`ui.info.client`** is no longer used; the key is kept so the i18n files do not lose an entry.

## Left for the integrator

- `tests/steps/seq.js` and the level files are E9's. `PAR`, `SEQ_PALETTES`, `SEQ_UNLOCKS`, `FOR_LATER` in
  `tests/levels.test.js` are pre-filled from the design; if a level lands with other numbers, change them there.
- Rule 8 of the rewrite prompt and CONTRACT §6 list the levels whose last hint is fixed: add the seq levels when
  they exist (the regular expression in `tests/prompt.test.js` already accepts `seq`).
- The copy cap of part 4 is 0 while the part has no story text. When the slots are filled, set the cap and the
  「第 4 段」 note in the prompt and README.
- `tests/e2e-i18n.js` and the other suites build their full saves from the level list, so they need no change;
  run them again after the merge.
- With stand-in levels copied into `src/levels` (not committed) the only unit failures were the ones a stand-in must
  cause (hint steps, i18n export, SPEC, not `sequence`, unlock chain, PAR, goals in the prompt).

## Tests

Final state of this branch (plain build, no seq level files):

- `node --test tests/`: 544 pass, 0 fail (537 at c00cb4e).
- `node tools/check-text.js`: 0 处错误，0 条提醒，30 处待补; exit code 0. `node tools/i18n.js export`: in sync.
- e2e, one at a time: e2e.js 993 / 0; dialogue 257 / 0; flow 151 / 0; textpack 27 / 0; transition 171 / 0;
  keyboard 122 / 0; i18n 369 / 0; lastrow 1784 / 0; v15-slots 92 / 0; side 148 / 0; v13-ui 139 / 0;
  hints-gate 6151 / 0; hints-ui 1058 / 0; artpack 108 / 0; portraits 65 / 0; overlays 184 / 0; board 252 / 0;
  v14-board 276 / 0; v14-truth 693 / 0.
  (textpack, transition, keyboard and i18n were run before the one-line `.end-line` change; the others after it.)
- `SPICE_DIST=dist/SPICE-seq-slots.html node tests/e2e-lastrow.js` (30 main levels, stand-ins): 1896 / 0.
- With `NODE_OPTIONS="--require ./tests/fixtures/side-preload.js"`: 5 failures, the same 5 as at c00cb4e.
