# NOTES v1.1: portraits (人物立绘)

The player's request (verbatim): 「现在的人物形象比较卡通，可以稍微画得好看一点。」

In v1.0 the cast were flat mascots with big round eyes. Δ was a yellow triangle with angry brows and two
epaulettes. 小伏 was a ring of purple circles. Rewop was a grey box with a visor. Latot was a "?" in a cloud.
The title screen showed the triangle mascot on legs. This change redraws all of them as one cast of polished vector
illustrations: believable proportions, small eyes, a warm key light and a cool cyan rim light, and the same line
weight and shading throughout.

Comparison sheets (each character large and at 96/56 px, the dialogue box on desktop and phone, the title screen,
the info panel):
- `shots/v11-portraits-before.png` (v1.0 art, from git HEAD)
- `shots/v11-portraits-after.png` (this change; also copied to
  `/mnt/project-files/spice-game/v1.1-preview/v11-portraits-after.png`, with one desktop dialogue screenshot
  `v11-portraits-dialogue-desktop.png`)

## What changed

Files:
- `src/portraits.js` (new): `SPICE.Portraits = { portrait(who), titleArt() }` as in CONTRACT §11.
  - `portrait(who)` returns an SVG string for `delta xiaofu rewop latot order`, and `''` for `narrator`, unknown
    keys or no key.
  - `titleArt()` returns the title-screen SVG.
  - Portraits use viewBox `0 0 160 160`; the title art uses `0 0 320 380`, as before.
- `src/ui.js`: `portrait(who)` and `deltaArt()` are now thin wrappers that call `SPICE.Portraits`. They return `''`
  and log a `[SPICE.UI]` warning if the module is missing or throws. Every caller (`showDialogueLine`,
  `clientFace`, the title screen) is unchanged.
  - `epaulette()` is removed: only the old portrait code called it. I checked every v1.1 worktree and none calls
    it outside that code.
  - `uid()` is kept. The portraits no longer use it, but the dialogue branch does (`uid('slog')`).
  - No other line of ui.js changed. No other v1.1 branch edits the old portrait block (HEAD lines 246–345), so this
    hunk should merge cleanly.
- `build.js`: `'portraits.js'` is added before `'ui.js'` (CONTRACT §0 order).
- `src/styles/portraits.css` (new): the micro-motion of the new art (see "Motion" below).
- `tests/e2e-portraits.js` (new): a standalone Playwright script with 51 checks.
- `docs/NOTES-v11-portraits.md`: this file.
- Not changed:
  - `src/style.css`. The existing `.dlg-portrait`, `.talk`, `.spark`, `.bolt`, `.title-art` and `.delta-idle`
    rules work as they are with the new art.
  - `tests/e2e.js`. Its one portrait check, "a client that is not a character has an icon without "?"", still
    passes.
  - `docs/CONTRACT.md`.

### The cast

Δ faces right, toward the dialogue box. Everyone else faces left, toward Δ, as their box sits on the right.

- **Δ, 前将军** (name colour amber):
  - A bald, weathered old officer whose skull is a true Δ, as the story's 「秃头三角形」 says. It has straight
    sides, a slightly blunted apex, and the jaw as its base.
  - Level grey brows, narrow eyes, a clipped grey moustache and a dry half-smirk. A temple scar, crow's feet,
    forehead lines and age spots.
  - He wears a dark ribbed turtleneck under a navy greatcoat. His shoulder boards have empty star holes (he lost
    his post), and he wears a muted ribbon bar.
  - Warm skin lit from the front, cool shadow on the far side, and a cyan rim on the back of the head. He blinks.
- **小伏, 追电少女** (cyan):
  - A young storm chaser with a huge violet-black static afro: curl texture, a cyan rim, and crackling sparks
    (`.spark`, as before).
  - Storm goggles pushed up into her hair, a short fringe, freckles, a raised brow, a cheeky grin and a
    lightning-bolt earring.
  - A navy windbreaker with cyan reflective stripes and a stand collar with a half-open zip. A chest strap carries a
    small storm meter. She blinks.
- **Rewop, 全知电网总管** (magenta): he is only ever seen on broadcasts, so he is drawn as one.
  - A pale, groomed man with a perfectly round sculpted afro. His eyes are hidden behind a black wraparound
    surveillance visor; one magenta eye light sweeps across it.
  - A small camera on his temple, a too-white PR smile, a black suit with a tall collar, and a grid-eye lapel pin.
  - A magenta rim from the screens. Scanlines are masked to his figure. Viewfinder corners frame him, and a REC dot
    blinks.
- **Latot la Noitcif, 量子无线充电之父** (green): he never appears in person; this is an archive hologram.
  - An old inventor with a domed bald forehead and a cloud of wild white static hair: the first static afro, an echo
    of 小伏.
  - Bushy white brows, round spectacles, a long nose and a drooping moustache. A wing collar and a bow tie, drawn as
    line only.
  - A projector beam from below and scanlines. Three slices of the image have slipped sideways, and a block of noise
    covers his eyes (lost data). The image flickers now and then. Archive corner marks and a barcode complete it.
- **工单** (`order`, for clients that are not characters, such as 地下室安保): a tilted clipboard with a metal clip,
  a lined work order and an amber bolt stamp. It is lit like the cast, with a cyan rim.
- **Title screen**:
  - Δ in a belted navy greatcoat with shoulder boards and a ribbon bar, hands behind his back, turned toward the
    logo. He uses the same head drawing as his portrait.
  - Behind him is a Δ of circuit traces with PCB pads, a cyan glow and static motes. He fades out at the bottom.
  - The `.bolt` arcs (`b1`, `b2`) and the `.delta-idle` group are kept, so `startLogoFx` in ui.js works unchanged.

### How it is drawn

- Pure inline SVG strings: no images, no external fonts, no `<text>`.
- Every call takes a fresh id prefix (`pt1-`, `pt2-`, …) for its gradients, clip paths, masks, filters and patterns.
  Two copies on one page, such as the dialogue box and the info panel, never share an id.
- Each root `<svg>` has `aria-hidden="true"` and `data-portrait="<key>"` (`"title"` for the title art). This is an
  extra attribute used by tests; the §11 API is unchanged.
- The same lighting recipe is used for every character:
  1. a base gradient;
  2. shadow shapes clipped to the silhouette;
  3. highlights;
  4. a rim crescent: the shape, masked by a copy of itself moved by about 2 units, with a 0.5 blur.
- Hair outlines and curl strokes come from a seeded generator (mulberry32), so the art is identical on every call
  and on every device.
- The Δ head is a shared function: the title art uses it mirrored.

### Motion (src/styles/portraits.css)

- `.pt-blink`: Δ and 小伏 blink every 5.2 s. The eyelids have opacity 0 by default.
- `.pt-scanx`: Rewop's eye light sweeps across his visor.
- `.pt-rec`: the REC dot blinks.
- `.pt-holo`: Latot's hologram flickers briefly once per cycle.
- These rules in style.css are reused as they are:
  - `.talk`: the dialogue box bobs the portrait while text types;
  - `.spark`: 小伏's sparks;
  - `.bolt` and `.delta-idle`: the title art.
- With reduced motion, the global rule in style.css stops every animation. The eyelids stay at their default
  opacity 0, so eyes stay open.

### Sizes (bytes of SVG per call)

| Drawing | Bytes | Limit |
| --- | --- | --- |
| delta | 9728 | about 14 KB |
| xiaofu | 13156 | about 14 KB |
| rewop | 10307 | about 14 KB |
| latot | 8094 | about 14 KB |
| order | 1926 | about 14 KB |
| title | 12243 | about 24 KB |

`src/portraits.js` is 42.5 KB of source. ui.js lost about 9 KB of old art. The build is 465.3 KiB.

## How to try it

1. Build: `node build.js`.
2. Open `dist/SPICE-MVP.html?unlockall=1`. The title screen shows Δ in his greatcoat.
3. Look at each portrait:
   - mos-1 (晶体管 01 「接通」): the opening story has Δ on the left and 小伏 on the right. The info panel shows
     小伏 as the client.
   - mos-2: the info panel shows the work-order clipboard (地下室安保).
   - mos-5: Latot's archive hologram, in the story and in the info panel.
   - gate-8: Rewop's street broadcast.
4. Phone layout: set the browser to 390×844. Portraits are 96 px there, and the title art is up to 240 px.
5. Run `node tests/e2e-portraits.js` for the checks. It writes `shots/e2e-portraits-*.png`.

## What I tested

- `node --test tests/`: 136 tests, 136 pass, 0 fail.
- `node tests/e2e.js`: 326 checks passed, 0 failed.
- `node tests/e2e-portraits.js`: 51 passed, 0 failed. It checks:
  - **Module**, for every key:
    - an SVG with viewBox `0 0 160 160` and the right `data-portrait`;
    - under 14 KB, with no `<text>` and no "?";
    - fresh ids on every call, and no id clash across all drawings;
    - `''` for narrator, unknown keys and no key.
  - **Title art**: viewBox 320×380, two `.bolt` arcs, `.delta-idle`, under 24 KB.
  - **Desktop 1440×900**:
    - the title art is at most 440 px wide;
    - typing mode: Δ is on the left at 168×168 and visibly drawn; `.talk` is on while text types (its animation
      is `talk`) and off after a click;
    - 小伏 is on the right;
    - Rewop (gate-8) and Latot (mos-5) are on the right at 168 px;
    - info panel: mos-1 shows 小伏, mos-2 and gate-2 show the clipboard, mos-5 shows Latot, never a "?".
  - **Phone 390×844 (touch)**: the title art is at most 240 px; Δ and 小伏 are 96×96, on the left and the right.
  - **Reduced motion**: no `.talk` bob, and the eyelids have opacity 0.
  - **Every page**: no console errors, page errors, `[SPICE.UI]` warnings, or requests other than `file:`.
- Looking at the art: every character was rendered at 480, 168, 96, 56 and 48 px and critiqued at each round (Δ 6
  rounds, Rewop 5, Latot 7, 小伏 at least 4, the title 3). The main fixes:
  - Δ: a cone- and onion-shaped skull became a straight-sided Δ with a jaw. Flat light gained a half-tone and cool
    shadows. Angry brows became level, and a dry smirk was added.
  - 小伏: the jaw was shortened and the neck and shoulders narrowed. The grin was made smaller. A fringe and a zip
    were added. A hard cheek shadow was softened.
  - Rewop: a helmet-like sphere became a groomed afro with a hairline. A white shirt blob became a tall collar.
    Full-frame scanlines made a dark box under the drop shadow, so they are now masked to his figure.
  - Latot: cartoon hair was replaced by a domed forehead with wild hair. A heavy bow tie became line only. A dark
    face became a lit green gradient. The moustache was toned down here, but it still read as a white bar of
    teeth; that was fixed later by fix-art's ART-3 (two thin drooping wings, see docs/NOTES-v11-fix-art.md).
  - Title: the emblem showed through the coat, so the fade now starts lower. The emblem's apex pad sat on his head
    like an antenna, so the head was lowered.
- The in-game screenshots for the sheets were taken at deviceScaleFactor 1: dialogue on desktop and phone, the
  info panel, and the title.

## Known issues / for the lead

1. **build.js merge.** This branch, transition (`'transition.js'`) and textpack (`'textpack.js'`) each edit the same
   `SCRIPTS` line, so the merge conflicts textually. Resolve to the contract order: `…, '@story-text',
   'textpack.js', 'story.js', 'levels.js', 'editor.js', 'portraits.js', 'transition.js', 'ui.js'`.
2. **`.scan` in src/style.css is now unused.** It animated the old Rewop's red scan bar. I left it so style.css stays
   untouched; it can be deleted after the merge.
3. **portrait() is called twice per dialogue line.** ui.js calls it once to test for `''` and once to render, and
   `clientFace` does the same. Each call builds an 8–13 KB string, which costs nothing noticeable. I left that code
   alone because it is not mine.
4. **Rewop's scanline mask uses `mask-type:alpha`.** Current browsers support it. Where it is missing, the mask
   falls back to luminance and the scanlines only show faintly over his dark suit. Layout is not affected.
5. **Art choices the player may want to weigh in on:**
   - The title art is darker and quieter than the old bright amber mascot; the logo now carries the screen.
   - Latot's white hair is big on purpose, as an echo of 小伏's static afro. It can be trimmed if it reads as comic.
   - Δ keeps a literally triangular skull, as the story describes him.
6. **Latot at 56 px.** In the info panel, Latot's hologram is the faintest drawing in the set. It still reads as a
   green figure with white hair.
