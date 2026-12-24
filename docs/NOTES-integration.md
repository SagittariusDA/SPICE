# NOTES — integration agent

What I changed after the four modules were finished, why, and how it is tested.

## Commands (all green)

| command | result |
| --- | --- |
| `node --test tests/` (CONTRACT §9, `npm test`) | 103 tests, 103 pass |
| `node build.js` | `dist/SPICE-MVP.html`, about 355 KiB |
| `node tests/e2e.js` (`npm run e2e`; `-v` lists every check) | 203 checks, 0 fail, about 75 s |

## Changes to shipped or test files

1. **`tests/index.js` (new).** On Node 22, `node --test tests/` treats `tests/` as a module path
   (`Cannot find module …/tests`) instead of a folder. Every module agent reported this. This file
   is what that path now resolves to, and it `require`s every `tests/*.test.js`. The command in
   the contract and `package.json` therefore works unchanged.
   - `node --test tests/*.test.js` and a bare `node --test` still work.
   - Neither of them picks up `index.js` or `e2e.js`.
   - A bare `node --test` also runs `scratch/editor-test.js`, a Playwright harness.
2. **`src/ui.js`: `SPICE.UI.debug.editor()` (extra).** It returns the live `SPICE.Editor`, so e2e
   can call `ed.getScreenRect('pin:IN:A.P')` itself, as the integration task asks. This is
   read-only access and changes no behaviour.
3. **`src/editor.js`: a bug fix for the ✕ delete badge stealing pin taps.**
   - **Symptom (found by playing every tutorial with real taps):** on a phone or tablet in mos-3,
     tapping the PMOS source pin S, as tutorial step 2 asks, **deleted the PMOS**.
   - **Cause:**
     - A newly placed part is selected and shows the ✕ badge at the top-right corner of its box.
       That spot is only about 16 CSS px from the top-right pin of NMOS (D), PMOS (S) and R (1).
     - `_hitTest` checked the badge (touch radius 20 px) before pins.
     - On desktop, a click slightly up and to the right of the pin did the same.
   - **Fix:**
     - (a) `_hitTest`: when a pin is closer to the press than the badge, the pin wins.
     - (b) `_badgeWorld`: the badge goes on the first spot that is at least 28 CSS px from
       every pin of the part. The candidates, in order, are the top-right, top-centre and
       top-left corners, middle-right, the bottom corners and middle-left. If none is far enough,
       it takes the roomiest.
     - Gates keep the old top-right spot. NMOS/PMOS move to top-left, R to middle-right, and
       HA/FA/MAJ to top-centre (see `shots/int-badge-tile.png`).
   - **Tests:** `scratch/editor-test.js` still passes 72/72. The e2e touch tutorial section catches
     the regression: I put the old code back in a scratch build, and e2e failed 8 checks on mos-3
     (phone and tablet).

No changes to `logic.js`, `levels.js`, `style.css`, `index.html` or `build.js`. All 16 reference
solutions pass with ★★★ and every wrong circuit fails, both in node and in the browser.

## tests/e2e.js — what it covers

- **Setup:**
  - Opens `file:///home/user/spice-game/dist/SPICE-MVP.html?fast=1` in a fresh context, which
    means an empty `localStorage`.
  - It fails on any `console.error`, `pageerror`, `[SPICE.UI]` warning (ui.js logs swallowed
    exceptions that way), or request that is not `file:`/`data:`/`blob:`.
- **Desktop 1440×900:**
  - **Title, manual, level select:** the title buttons, the manual opening and closing, the level
    select with 16 buttons (15 locked).
  - **mos-1 with real mouse input:**
    - `dialogue-next` advances; `dialogue-skip` closes the chain.
    - Each tutorial step advances on the right action. A click on switch A toggles it. A mouse
      drag from `ed.getScreenRect('pin:IN:A.P')` to `pin:OUT:Y.P` makes the wire, and the lamp
      reads Z → 1 → 0.
    - The netlist shows `V1 A Y DC 0`. Run gives ★★★ and the save is written.
  - **`next` flow:** `next` plays the after-dialogue, then mos-2 opens with its story and
    tutorial, and `tutorial-skip` closes it.
  - **Every level:**
    - With `gotoLevel`, every `wrong[]` circuit is loaded through `setCircuit` and `run` is
      clicked. It must show a visible `fail-message`, no `result-pass`, and
      `lastResult.passed === false`.
    - Then the reference solution must give `result-pass`, where the lit stars equal
      `lastResult.stars` and are at least 1. All 16 must also be ★★★.
  - **gate-1 with the real mouse:** `clear`, `hint`, palette NAND, click the part then the
    `delete` button, place it again, drag 3 wires, live sim, run, pass.
  - **gate-2 netlist typing:**
    - A bad line gives "第 2 行…" and leaves the canvas untouched.
    - A good body gives "已同步", makes 2 parts, and passes.
  - **Reload:**
    - `start` says 继续游戏, the save has 16 done, and all levels are unlocked.
    - The level select shows `★ 48 / 48`, and the gate-5 circuit is restored.
  - **Reset:** `reset-progress` clears the save.
- **Touch (`hasTouch`), phone 390×844 (`isMobile`) and tablet 1024×768:**
  - mos-1 from `start`: dialogue skipped by tap, switch tapped, two-tap wiring A→Y, the tutorial
    tapped through, run, pass. The result buttons must be at least 40 px tall.
  - On the phone: `retry`, then the 网表 and 任务 tabs.
  - Then every other tutorial level (mos-2, mos-3, mos-4, gate-1, add-1) with
    `gotoLevel(id, {tutorial:true})`:
    - each step is followed with taps, and the test waits 300 ms because the bubble slides for
      200 ms;
    - the remaining reference parts and wires are added by tapping;
    - run, then expect a pass.
- **Screenshots** (`shots/e2e-*.png`, deviceScaleFactor 1): title, level select, dialogue, tutorial,
  result (mos-1), fail (mos-2), switch-level (mos-5), gate-level (gate-5), netlist (gate-5 panel),
  result-add3, level-select-done, phone-title, phone-dialogue, phone (wired mos-1), phone-result,
  phone-netlist, phone-info, tablet.

## Scratch tools (not shipped, `scratch/int-*.js`)

- `int-tutorials.js [desktop|tablet|phone] [nofast]`: plays all 6 tutorial levels with real input.
- `int-levelshots.js [tablet] [ids]` + `int-montage.js`: one screenshot per level with its reference
  loaded, and a montage of them (`shots/int-montage.png`).
- `int-phoneshots.js ids`: all three phone tabs for a level (`shots/int-phone-*.png`).
- `int-badge.js` + `int-tile.js`: where the ✕ badge sits on each part type, on desktop and phone.
- `int-fxgl.js`: forces WebGL FX (`?fx=gl`) at normal speed and passes mos-5 and gate-8. No page
  errors; only the GL driver "GPU stall" warnings.
- I re-ran the other agents' scripts against the final build. All are green:
  - `scratch/full.js`: 16 levels through the whole story, ★ 48/48 after reload;
  - `scratch/smoke.js`;
  - `scratch/tut.js` and `scratch/tut.js phone`;
  - `scratch/editor-test.js`: 72/72.

## Remaining issues (not fixed; cosmetic or by design)

- **Phone board size:** on a portrait phone the 1000×600 board is fitted to the width, about
  376×226 px, with empty space above and below. Pinch-zoom works. Every level's IO already spans
  the board's full width, so fitting to the used area would not help much. A real fix would be a
  portrait-specific layout (rotated IO).
- **Tutorial bubble movement:** the bubble slides for 200 ms (`transition: left/top`) when a step
  changes. During that time it can pass over the next target pin, so a press within 200 ms of the
  step change can land on the bubble. Humans are slower than that; e2e waits 300 ms.
- **Pass FX over the result card:** the spark burst (`SPICE.FX.burst` at the canvas centre) is
  drawn on `#fx-top`, above the overlay, so for about 1 s it overlaps the result card text. It is
  transient and by design, since the contract puts `fx-top` above the UI.
- **Long goal chip on tablet:** on a 1024×768 tablet, add-3's long goal chip sits over the top
  edge of the board (empty area, no parts hidden).
- **Netlist header width:** comments in the netlist header are wider than the panel. The header
  scrolls horizontally (`overflow-x:auto`).
- **add-3 wire crossing:** the FA's outputs (S above COUT) cross on the way to S2 above S1. This
  comes from the output order and the layout in levels.js.
- **Portraits for non-character clients:** clients that are not characters (LEG 仓库, 抵抗小组, …)
  show Latot's silhouette (the UI's choice).
