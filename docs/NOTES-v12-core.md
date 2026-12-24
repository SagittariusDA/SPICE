# v1.2 core: the runtime for side levels (支线练习关)

Branch `v12-core`, from 2b71b50. Spec: CONTRACT §13 (and §6, §8, §10, §11). This note says what was built, what a
side level's files must look like for the runtime to take them, and what is left for the integrator.

## What was built

| File | What changed |
|---|---|
| `src/levels.js` | `SPICE.MAIN_LEVELS`, `SPICE.sideLevelsOf(id)`; a side level's fields are checked when the levels are assembled (list below); side levels get `fact: ''` when the text has none and never have dialogue. In Node, `SPICE._extraLevelDirs` adds level folders (tests only). |
| `src/story.js` | In Node it reads the built-in text through `TextPack.loadBuiltin()`; side ids get no dialogue. |
| `src/textpack.js` | No fixed list of 16. New: `parseLevelId`, `isSideId`, `sortLevelIds`, `idsIn`, `levelIds(base, opts)`, `loadBuiltin({ dir, extra })`, `levelFileIds({ extraLevelDirs })`, `sideFiles`; getters `LEVEL_IDS`, `MAIN_LEVEL_IDS`. `validate(pack, base, opts)` and `merge(base, partial, opts)` know side entries. Only the validation and merge part of the file was edited. |
| `build.js` | `node build.js --fixtures` → `dist/SPICE-fixtures.html`. The build merges `text/story.zh-CN.json` with every `text/side-*.json`, validates it against the level files, and assembles the level data in a vm before it writes: a side level with a wrong field or without text stops the build. Exports `assemble`, `storyText`, `OUT_FIXTURES`, `FIXTURE_DIR`, `FIXTURE_TEXT`. |
| `tools/check-text.js` | The default check reads the story file and the side files together. `--merge` without `--out` writes each side level back into its own `text/side-*.json`. |
| `src/ui.js` | Helpers `isSide`, `mainLevels`, `sideLevels`, `sidesOf`, `homeOf`, `nextMain`, `prevMain`, `nextAfter`, `levelNo`, `isOpen`. Level list, level header, result card, end card, 「继续游戏」, `?level=`, scenes and the transition all go by the main path. Nothing in the settings screen was touched. |
| `src/styles/side.css` | New: side nodes in the level list, the 支线练习 block, the end card's line. |
| `tests/fixtures/side-levels/` | Three fixture side levels (`gate-1s8`, `gate-1s9`, `mos-5s9`), their text and steps. `tests/fixtures/side-preload.js` puts them into the unit tests. |
| `tests/e2e-side.js`, `tests/side.test.js` | New. |
| other tests | No test assumes 16 levels any more; where a test walks the story it uses `MAIN_LEVELS`. `tests/hints-steps.test.js` merges `tests/steps/*.js`. |

## What a side level must be (enforced)

Thrown by `src/levels.js` when the levels are assembled, so `node build.js` and every unit test stop:

- `parent` is the id of a main level; `side` is a whole number 1 to 9; `id === parent + 's' + side`.
- `tier` is the parent's tier; `num === parent.num + side / 10`; `unlocks === null`.
- The level file has no `dialogueBefore` / `dialogueAfter`.
- A main level's id never ends in `s<n>`.

Checked by the build (`build.js` → `TextPack.validate` with the ids of the level files):

- Every level file has a text entry with `client` and `brief`. `fact` may be missing or empty. `keep` is allowed.
- `before` / `after` on a side level is a warning and is left out of the game.
- A text entry whose id has no level file is an error.

Checked by the unit tests (`tests/levels.test.js`, `tests/hints-steps.test.js`):

- Everything §6 asks of a level: `layout` for every input and output, `tests`, a `solution` that passes with 3 stars,
  at least two `wrong` circuits that fail, three hints.
- The palette holds only parts the player owns when the home is passed.
- `tests/steps/<group>.js` exports `{ STEPS, EXCEPTIONS }`. Every side level has a `STEPS` entry or an `EXCEPTIONS`
  entry; an exception is taken only for the first side level of its home.
- The "previous pass card" a hint may lean on: for a side level it is the home's card plus the facts of the earlier
  side levels of the same home.

## Decisions

- **The practice link is its own block.** The spec suggested 「练习新零件（2 关）」 in or under the 新零件 block. It is
  a block of its own, 「支线练习（n 关）」, because the 新零件 block is not always about the same part: mos-2 unlocks
  PMOS while its side levels practise NMOS, and mos-4 has side levels and no 新零件 block. It is a link in a block and
  not a third button, so the button row and the f5 layout stay as they were.
- **The cue on a card with no block.** A side level without a fact has no block on its result card, and the card
  can still be cut on a small screen (330×500). The cue (`result-more`) is now always made; with nothing to name it
  reads 「还有更多」 and goes to the end of the card.
- **Side header.** 「门电路 01 · 支线 2」, never the number 1.2.
- **Scenes.** A side level plays none. When the player takes the practice link from the home's result card, the
  scenes that 下一关 would have played after the home play first, so nothing of the story is skipped or played out of
  order. Opening a side level from the level list does not trigger the home's missed after-scene; the next main level
  still does.
- **Saves.** The save format is unchanged. A v1.1 save loads as it is; side levels just have no entry yet.
- **In-game text import.** After the scope change (players no longer change text or portraits in the game) only the
  build-time path was done and tested for side text. The §13 sentence about v1.1 packs importing in the game is
  moot once branch v12-files lands.

## Left for the integrator

- `tests/side-gate-a.test.js` (branch v12-gate-a) has one test that fails once all four groups are in one tree: its
  play-order check takes the levels up to gate-5 and expects gate-5 to have no side levels. The data is right; the
  test's slice is wrong.
- `VERSION_LABEL` is still v1.1 and tests assert it.
- `text/PROMPT-rewrite-story.md` still speaks of 16 levels and says nothing about side text.
- `tests/artpack.test.js` (G4) checks the 任务 faces against the levels' clients. A side level whose client is a
  character other than 小伏 or 「Latot 档案」 makes it fail until `TASK_SLOTS` and the READMEs are brought in line.
- `tests/e2e-hints-gate.js` now runs its last-row checks on side levels too. On a trial tree with the 28 side levels
  of the four content branches, 44 of 4150 checks fail: hints and goals that leave one or two characters alone on
  their last row (20 side levels; the log names each text and screen size). The texts need rewording.
- `tests/e2e.js`, tutorial walk: 「last step points at run」 fails for gate-1s1, whose last step (`until: 'ran'`)
  points at `input:A`. Either the step's target becomes `run` or the check is kept to the main levels.
- With the 28 side levels in, everything else of `tests/e2e.js` (838 checks), `e2e-side` (147), `e2e-transition`
  (143) and `e2e-dialogue` (270) pass, and the unit tests pass but for the gate-a test above.
- Two checks are unsteady and were so before this branch: `e2e-artpack` waits up to 20 s for a title arc that
  flashes at random (about one run in three misses one of its three waits), and `e2e-hints-ui` measures gate-1's
  star rhythm by frame times (it missed by a few ms in runs that shared the machine, and passed when run alone).
- `tests/e2e-textpack.js` drives the in-game import that branch v12-files removes; the two branches will meet there.

## How to run

```
node build.js                 # dist/SPICE-MVP.html
node build.js --fixtures      # dist/SPICE-fixtures.html, with the fixture side levels
node --test tests/
NODE_OPTIONS="--require ./tests/fixtures/side-preload.js" node --test tests/
node tests/e2e-side.js        # the game's side levels, or the fixtures when it has none
SPICE_DIST=dist/SPICE-fixtures.html node tests/e2e.js    # any e2e suite on the fixture build
```
