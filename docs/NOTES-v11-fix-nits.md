# v1.1 fix round: the nits left by the last verification (fix-nits)

Branch `v11-fix-nits`, starting at master 60d09e2. Five small items; each has its own commit.
Scratch folder with the scripts, logs and screenshots: `/home/user/spice-stage/v11/fix-out/nits/`.

| Item | Where | Status |
| --- | --- | --- |
| N1 | `src/ui.js` `logLineEl`, `fitWho` (new), `fitLogLines`, `watchLog` (new) | fixed |
| N2 | `src/style.css`, the comment above the `text-wrap:pretty` rule | fixed |
| VB-1 | `src/ui.js` `showResult`, `runInner`, `pressTime` (new) | fixed |
| VB-3 | `src/ui.js` `loadSave`, `savedHints`, `hintCount` (new) | fixed |
| ART-DOC | `docs/NOTES-v11-portraits.md`, the Latot line | fixed |

## N1: a renamed character's name was cut in 回看 and 剧情回顾

- **Cause.** `logLineEl` estimated the width of the name (0.55 em per Latin letter) to decide whether it gets a row
  of its own (`.wide-who`). 「OMEGA-7」 (79.6 px) and 「Mmmmmm」 (90.8 px) were estimated to fit the 67.2 px name
  column and were cut with an ellipsis.
- **Change.**
  - `logLineEl` no longer sets `wide-who`.
  - `fitWho(lines)` measures the rendered name. It first takes the class off every line, then puts it on each line
    whose name runs over its box: `scrollWidth > clientWidth`, or the text is wider than the box by more than
    0.05 px (`scrollWidth` is a whole number, so a name less than a pixel too wide would slip through).
  - `fitLogLines` calls `fitWho` first, so the measurement runs when the lines are in the page (回看 when it opens,
    a scene of 剧情回顾 when it is opened) and on every refit.
  - `watchLog(body)` replaces the two `watchWidth` calls for transcripts. It refits when the transcript's width
    changes and also when the window crosses 820 px. The second part is needed: the 剧情回顾 card is 760 px wide
    on both sides of that width, so its size does not change when the name column appears.
  - Below 820 px the name runs in before the text and cannot be cut; no line gets the class there (on master the
    class was set but had no effect).
- **Tests.** `tests/e2e-dialogue.js`, section "小伏 renamed … (N1)", for 「OMEGA-7」 and 「Mmmmmm」 at 1440×900:
  回看 and 剧情回顾, no name cut, the long name on its own row with its text in line with the others, Δ still in
  the name column, then 800 px wide and back. 18 new checks; 10 of them fail on a build of master. With only the
  820 px listener removed, 4 fail (剧情回顾 opened narrow, then widened).
- **Measured** (`names.js`, `cmp.js`; logs `out/names-fix.log`, `out/names-master.log`, `out/names-cmp.log`):
  every line of all 40 scenes in 剧情回顾 plus 回看 in three replayed scenes, at 1440×900, 900×700, 844×390 and
  390×844, for the built-in text, the model A and model B test-3 rewrites, and 小伏 renamed 「OMEGA-7」, 「Mmmmmm」,
  「WWWWWWW」, 「欧姆大人三」, 「小伏特加」 and 「Dr. Ohm」. 36 runs, 7,640 lines.
  - Cut names: 0 now. On master 657 (73 lines in each of the 9 runs with the three long Latin names at the three
    wide sizes; 844×390 uses the wide layout too).
  - Layout against master, line by line (position and size of the line, the name box and the text, within
    0.15 px): identical for the built-in text, both rewrites, 「欧姆大人三」, 「小伏特加」 and 「Dr. Ohm」 at every
    size. The only differences are the runs with the three long Latin names at the wide sizes, where the name now
    has its own row.
  - Looked at: `out/names-fix-OMEGA-7-1440.png` (剧情回顾, the name on its own row in 小伏's colour).

## N2: stale comment in src/style.css

The comment said `text-wrap:pretty` is not used on `.dlg-text`. It now says that the story text sets it in
`src/styles/dialogue.css`, that `.dlg-text` holds the whole line from the first character, and that `fitLastRow`
handles what the browser's wrapping leaves. No rule changed.

## VB-1: the result card could pass 2 s on a slow landscape phone

- **Cause.** Three delays could add up on a slow device, and the 0.12 s minimum entrance came on top:
  1. the card was added late (the verifier saw 1,874 ms);
  2. the browser started the entrance well after the frame in which the card was added (the first paint of the
     card is heavy: at 4x throttle the animation started 100–230 ms late);
  3. the clock started inside `runInner` after the simulation, 30–160 ms after the press at 4x throttle
     (`gap.js`: the click's own time stamp against the time its handler ran).
- **Change.**
  - `showResult` (`fitRise`): with less than 0.12 s (`RISE_MIN_MS`) left before 1.8 s after the press, the card
    gets `animation:none` and is shown at once. This is checked when the card is added and again on the first
    frame. A card with 0.12–0.35 s left keeps a shortened entrance, as before.
  - `showResult`: a timer at 1.8 s after the press drops whatever is left of the entrance. On a device that keeps
    up, the entrance is over by then and nothing is seen.
  - `runInner`: the clock is taken first, from `pressTime()`: the time stamp of the click or key event being
    handled (`window.event.timeStamp`) when it is at most 1 s old, otherwise now. `debug.run()` has no such event
    and uses now.
  - I tried refitting on `animationstart` as well and dropped it: on this machine (software rendering, load 4–6)
    the desktop card then lost its entrance in most runs.
- **CONTRACT §11 'Run pacing'** now states the three points above; the rest of the paragraph still matches the
  code (row step, catch-up, pause, `?fast=1`).
- **Tests.** `tests/e2e-hints-ui.js`, pacing section:
  - the 1.7 s stall: the card has no entrance (`animationName` none, opacity 1 when added) and is fully shown
    within 2 s. This replaces the check that the entrance is cut to 0.12 s;
  - a 1.2 s stall: the card keeps a shortened entrance of 0.12 s or more;
  - a style sheet that stretches the entrance to 5 s: the card is fully shown within 2 s;
  - a click handled 300 ms after it happened: the card is added about 1.55 s after the press itself.
  - On a build of master 5 of these fail (stalled run 2,082 ms; 5 s entrance 6,231 ms; late click 1,854 ms added
    and 2,205 ms fully shown).
- **Measured** (`pace.js`, the verifier's script with a `pre` column; press to opacity 1; 3 runs each; logs
  `out/pace-fix-final.log` and `out/pace-master-2.log`, run one after the other). Load average 3.5–4.1 during
  the fix runs and 3.1–5.4 during the master runs, on 4 CPUs.

  | Setting | Level | Fix: best – worst (ms) | Master: best – worst (ms) |
  | --- | --- | --- | --- |
  | 844×390 DSF 3 touch, 1x | add-3 | 1,796 – 1,811 | 1,816 – 1,835 |
  | 844×390 DSF 3 touch, 1x | gate-7 | 1,770 – 1,794 | 1,805 – 1,826 |
  | 844×390 DSF 3 touch, 4x | add-3 | 1,764 – 1,844 | 1,964 – 2,143 |
  | 844×390 DSF 3 touch, 4x | gate-7 | 1,644 – 1,817 | 1,897 – 2,044 |
  | 390×844 DSF 3 touch, 1x | add-3 | 1,763 – 1,819 | 1,821 – 1,844 |
  | 390×844 DSF 3 touch, 1x | gate-7 | 1,771 – 1,800 | 1,818 – 1,832 |
  | 390×844 DSF 3 touch, 4x | add-3 | 1,646 – 1,838 | 1,874 – 1,925 |
  | 390×844 DSF 3 touch, 4x | gate-7 | 1,761 – 1,792 | 1,899 – 2,019 |
  | 1440×900 mouse, 1x | add-3 | 1,821 – 1,882 | 1,891 – 1,927 |
  | 1440×900 mouse, 1x | gate-7 | 1,815 – 1,929 | 1,899 – 1,911 |

  - No run of the fix passed 2 s, here or in the two earlier rounds of the same script (`out/pace-fix-2.log`,
    `out/pace-varA.log`: worst 1,893 ms).
  - Desktop at 1x: the card is added at the same time (1,560–1,639 ms against 1,570–1,647 ms on master) and still
    has its entrance (0.23–0.25 s). On this busy machine the entrance started 50–200 ms late, so the 1.8 s timer
    ended it at opacity 0.81–0.96 in these six runs; on master it ran to the end (fully shown at 1,891–1,927 ms).
    On a machine that paints the card within a frame the timer finds the entrance already over.

## VB-3: odd values in save.hints were read as counts

- **Cause.** `Number()` coercion in `loadSave` and `savedHints`: `true` loaded as 1 hint, `[2]` and `'2'` as 2.
- **Change.** `hintCount(v)`: a count only when `typeof v === 'number'`, finite and above 0 (then floored);
  anything else is 0. `loadSave` clamps to 99 and `savedHints` to the level's number of hints, as before.
- **Tests.** `tests/e2e-hints-ui.js`, hints section: a save with `true`, `[2]`, `'2'`, `null`, `{n:2}`, `1e400`,
  `2.9` and `2`. The first six read as 0, the last two as 2, the loaded save keeps only those two, and the hint
  card shows 2 hints. 4 new checks; 2 fail on a build of master. One older check changed its expected value
  (`gate-5` is 2 after the new block, was 1).

## ART-DOC: the moustache sentence in the portraits notes

`docs/NOTES-v11-portraits.md` said Latot's moustache "was toned down so it no longer reads as teeth". It now says
that it was toned down there but still read as a white bar of teeth, and that fix-art's ART-3 fixed it, with a
pointer to `docs/NOTES-v11-fix-art.md`.

## Left as it is

- `docs/CONTRACT.md` §8 says of `save.hints` that "a count is read as 0…the level's number of hints". That is
  still true; it does not say that only finite numbers count. The line is outside the lines this round owns.
- The 1.8 s timer can end a late entrance part-way (see the desktop note under VB-1). That is the intended
  trade: the 2 s limit comes first.
- `pressTime()` reads `window.event`, which is the only way to reach the event from inside `runInner` without
  changing `doRun` and its callers (outside this round's functions). Where it is missing the clock starts when
  `runInner` starts, as before.

## Test run (final)

`node build.js`, then every suite one after the other, load average 3.9–6.7 on 4 CPUs.

| Suite | Passed | Failed |
| --- | --- | --- |
| `node --test tests/` | 207 | 0 |
| `tests/e2e.js` | 373 | 0 |
| `tests/e2e-dialogue.js` | 222 | 0 |
| `tests/e2e-hints-gate.js` | 586 | 0 |
| `tests/e2e-hints-ui.js` | 370 | 0 |
| `tests/e2e-portraits.js` | 65 | 0 |
| `tests/e2e-textpack.js` | 168 | 0 |
| `tests/e2e-transition.js` | 73 | 0 |

Against a build of master (`git archive 60d09e2`, built in the scratch folder) the new checks fail:
`e2e-dialogue.js` 212 passed and 10 failed, `e2e-hints-ui.js` 363 passed and 7 failed.
