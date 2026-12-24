# NOTES v1.1 fix-art: the art review fixes

> v1.2: the in-game import, export and mirror described here are gone. Text comes only from text/story.zh-CN.json and pictures only from art/<slot>.<ext>, both at build time. See docs/NOTES-v12-files.md.

Player request 3: the character art looked too cartoonish, so v1.1 redrew it as SVG in `src/portraits.js`
(`docs/NOTES-v11-portraits.md`). The art review then found construction faults in that art (ART-1 … ART-7). The
verifier confirmed five and refuted two. This round fixes the five confirmed items, within the lead's limits:

- ART-3: no change to the "cap" (the flat top of the shading block on Latot's head). It is a matter of taste.
- ART-4: only the far brow and the crow's feet. The cheek triangle is intended and stays.
- ART-5 and ART-7 were refuted, so they are left alone.

The style and the characters stay as they were. Each fix changes the shapes that were wrong and nothing else.

## Summary

| Item | Character | Function in `src/portraits.js` | Status |
| --- | --- | --- | --- |
| ART-1 | 小伏 | `xiaofu()` | fixed |
| ART-2 | title art (Δ in his greatcoat) | `titleArt()` | fixed |
| ART-3 | Latot | `latot()` | fixed (the "cap" sub-claim is left, as decided) |
| ART-4 | Δ (portrait and title art) | `deltaHead()` | fixed (the cheek triangle is kept, as decided) |
| ART-6 | Latot | `latot()` | fixed |
| ART-5 | Rewop | – | left: refuted |
| ART-7 | phone dialogue card | – | left: refuted |

## Files changed

- `src/portraits.js`: `xiaofu()`, `deltaHead()`, `titleArt()` and `latot()`. `rewop()`, `order()` and the helpers
  are unchanged. The API (`SPICE.Portraits.portrait(who)`, `titleArt()`) and the CSS hooks are unchanged.
- `tests/e2e-portraits.js`: a new section, "construction", with 12 regression checks (below).
- `docs/NOTES-v11-fix-art.md`: this file.

Not changed: `docs/CONTRACT.md` and the in-game manual (`src/ui.js`, 卡住了). No documented behaviour changed. The
contract only lists the API, and the manual says nothing about the art.

New test hooks. These are attributes on shapes, used only by the checks. They are not part of the contract:

- `data-part="ear"` on 小伏's ear lobe.
- `data-part="far-brow"` and `data-part="far-crowsfeet"` on Δ's head.
- `data-part="coat"`, `"belt"` and `"back-rim"` in the title art.
- `data-part="moustache"` and `data-part="scanlines"` on Latot.
- The ids of new shapes, which end in `-k` (小伏's side lock), `-na` (the title's near sleeve), `-co` (Latot's
  coat) and `-bp` (his projector beam). (Repair round: `-co` and `-bp` are gone again; see VA-3 below.)

SVG sizes (the test limit is 14 KB for a portrait and 24 KB for the title art):

| Drawing | master | now |
| --- | --- | --- |
| Δ | 9,728 B | 9,779 B |
| 小伏 | 13,156 B | 13,336 B |
| Latot | 8,094 B | 8,884 B (9,899 B after the repair round) |
| title art | 12,243 B | 12,406 B |

## Per item

### ART-1 小伏: the face was a cut-out polygon

The fault: the back of her face ended in two straight segments (`…93 103L98 80L80 60Z`), with a sharp corner at the
temple. The face rim (`shape(I + 'f', face, -1.6, 0)` and `rim(I + 'f', '#ffe1c2', …)`) drew a pale line along
that edge and under the jaw. The ear lobe sat half off the edge. The face read like a paper mask on the afro.

What changed in `xiaofu()`:

- **The face path.** Its back edge is now one curve from the jaw angle (92.4,102.6) up the cheek to the temple:
  `…C77 113.8 86 109 92.4 102.6C95 99.4 96.2 94 96.2 88C96.2 80 93 71 86 64.4C84 62.6 82 61.2 80 60Z`. This is close
  to the verifier's suggestion.
- **A side lock.** This new shape (`lock`, id ending in `-k`) brings the afro down over the temple to the ear. Its
  front edge is a curly hairline. It uses the afro's gradient and the afro's curls. The curls are now one group
  (`<g id="…cu">`), defined once and used twice, once clipped to the afro and once to the lock.
- **The ear lobe.** It is drawn just before the lock, so it hangs out from under the hair. Before, it was drawn
  after the fringe.
- **The face rim is gone.** The face's shape no longer has a rim mask. The lock hides the back edge, so the rim lit
  nothing a player could see except the underside of the jaw. I also tried the verifier's other fix, the offset
  (-1.6, 1.2). It left a small pale wedge at the jaw angle.
- **The neck.** Its top now reaches up under the jaw angle and the ear (to y 100, with the shadow to y 101). This
  closes a dark gap that the new jaw line opened.

How it was tested:

- `tests/e2e-portraits.js` has three checks, measured with `isPointInFill` on the shapes:
  1. Points along the back of the face (x ≥ 88, y 66–98, every 0.25 units) must all lie under the lock or the
     fringe. On master, 128 of 133 lie bare. Now 0 of 135 do.
  2. If the face has a rim mask, no point just inside the underside of the jaw may be lit. On master, 91 of 132
     are lit. Now there is no face rim.
  3. At least 10% of the ear lobe must lie under the lock. Now 19% does; on master 0% does.
- Renders in game: the 168 px dialogue portrait at 1440×900 (DSF 1 and 2), the 96 px portrait at 390×844 (DSF 3),
  and the 56 px 任务 face of mos-1 (DSF 1, 2 and 3). I looked at each render at 1:1 and magnified. The corner, the
  straight edge and the pale jaw line are gone at every size. The lobe sits in the hair. Nothing new looks wrong:
  there is no gap at the neck, no hair edge below the afro, and the silhouette is the same.

### ART-2 title art: floating sleeve stumps and a crossing back rim

The faults:

- The near sleeve ended in a flat cut in mid-air, past the coat's waist.
- The coat's cyan back rim was drawn after the sleeve. It crossed the sleeve's own rim and kinked into a '<' at
  (244,296).
- The far sleeve showed as a dark shelf beside the belt.

What changed in `titleArt()`:

- **The near sleeve** is a new shape (id ending in `-na`), taken from the verifier's suggestion:
  `M252 176C268 196 272 236 262 274C256 282 248 286 242 284C244 250 244 216 240 190Z`. Its end tucks in behind his
  back at the waist, inside the coat's outline, as if the hands were clasped behind him. Its cyan rim runs along
  the sleeve's outer edge (t 0.1–0.9 of that curve, `M256.4 182.6C267.3 201.6 270.4 232 264.6 262.6`). The rim is
  drawn 3.2 wide and clipped to the sleeve, so 1.6 shows, as before, and it never leaves the sleeve.
- **The coat's back rim.** The part over the sleeve, with its kink, is gone. The rim now starts below the sleeve,
  at the belt's end: `M246 292C252 324 258 352 262 380`. It is drawn after the folds.
- **The far sleeve** is removed. The coat hid all of it except the shelf by the belt, and his arm can be behind his
  body. The verifier's other option was to move its end inside the coat. That still leaves about 11 square units
  showing; removing it leaves none.

How it was tested:

- `tests/e2e-portraits.js` has three checks:
  1. The sleeve's lowest point must lie inside the coat. Less than 60 square units of the sleeve may hang below
     y 276 outside the coat and belt. On master, the lowest point (250.1,288) is outside, and 215 square units hang.
     Now the lowest point (245.3,284.5) is inside. The 37 square units that remain are the rounded end of the sleeve
     where it turns behind his back.
  2. If the back rim is drawn after the sleeve, no rim sample may lie over the sleeve. The rim may not turn more
     than 15° between 1-unit steps. On master, 89 samples lie over the sleeve and the kink turns 38.7°. Now 0
     samples lie over it, and the largest turn is 0.1°.
  3. Filled paths drawn before the coat in his figure may show less than 20 square units outside the coat and
     belt. On master, 518.5 square units show. Now 0 do.
- Renders in game: the title art at 440 px (1440×900, DSF 1 and 2) and at 240 px (390×844, DSF 3), at 1:1 and
  magnified. There is one clean rim on the sleeve and one down his back. The sleeve turns in at the waist, and
  there is no shelf on the far side. The logo, the emblem and the head are unchanged.

### ART-3 Latot: the lower face read as a teeth-baring muzzle

The fault: the moustache was a near-white band (W at .5) with strand strokes on it, which read as teeth. It sat
over a dark lower face that jutted forward to a chin about 6 units behind the nose tip. At 168 px and 96 px he
looked like he was baring his teeth. At 56 px he looked like a shouting head.

What changed in `latot()`:

- **The moustache** is now two thin drooping wings, from the verifier's path:
  `M53 96C57 93.4 62 93 66 94.2C70 93 76 93.6 80 96.4C81.4 99 81 102 79.6 104C77.6 100.6 72 97.6 66 97.4C61 97.4 57 99.4 54.4 102C53 100.4 52.4 98 53 96Z`.
  It is about 3–4 units tall at the centre and is drawn in D (#9dffc9) at .4 instead of W at .5.
  - I compared D at .35 and .45 and W at .35 and .28 at the in-game sizes (168, 96 and 56 px). All of them removed
    the teeth. At .35 the moustache almost disappears in the 56 px face at DSF 1. D at .4 keeps it visible there
    without making it a bar.
  - His drooping moustache, seen from the side, hangs a little in front of his lip. That is on purpose.
- **The strand strokes are gone.**
- **The mouth line** moved up under the moustache, to y ≈ 101. It was at y ≈ 105, in the middle of the dark area.
- **The chin is pulled back** in both the face path and the face outline stroke:
  `…C57.4 99.4 60.2 104 62.8 107.4C64.8 110.4 67.4 111.8 70.6 111.8C78.2 111.2 86 107.6 92 101`. Below y 106, the
  face's front is now 10.2 units behind the nose tip; on master it was 6.2. The face ends at y 111.8 instead of
  114.9. The profile now reads: nose, moustache, receding chin.
- **The lower face is lit** from below by the projector beam. A green gradient (G at .32 at y 116, fading to 0 at
  y 94) is clipped to the face. The face under the moustache is now as light as his cheek, not darker.
- **Not changed:** the shading block on the back of his head (the "cap" sub-claim), as decided.

How it was tested:

- `tests/e2e-portraits.js` has three checks:
  1. The moustache must be at most 5 units tall at the centre (x 63–69), with no stroke lying on it for most of
     its length. Now it is 4.1 units with 0 strokes. On master (with a test hook added) it is 7.3 units with 1
     stroke, the strands.
  2. Pixels, from the SVG drawn to a canvas at 4 px per unit on the page background (#070b18): the moustache may be
     at most twice as bright as the face under it, and the face under it must be at least as light as his cheek.
     Now the moustache's luma is 110.9, the face under it 64.8 and the cheek 56.4. On master the values are 133.6,
     49.7 and 56.4, so the moustache is 2.7 times as bright and the area under it is darker than the cheek.
  3. The chin must stay at least 8.5 units behind the nose tip. Now it is 10.2; on master it is 6.2.
- Renders in game: the 168 px portrait in mos-5's story (DSF 1 and 2), 96 px on the phone, and the 56 px 任务 face
  of mos-5 (DSF 1, 2 and 3), at 1:1 and magnified. The white bar over a dark mouth is gone at every size. At 56 px
  the face reads as a head with spectacles and a moustache.

### ART-4 Δ: the far brow and crow's feet stuck out past his skull

The fault: the far brow ended at x ≈ 116, but the skull's edge there is at x ≈ 111.5, so a grey stub stuck out
into the background. The far crow's feet also ended outside. The title art draws the same head, mirrored, so it
showed there too. On the title screen it is larger and points toward the logo.

What changed in `deltaHead()` (shared by the portrait and the title art):

- **The far brow** now ends inside the skull's edge (x 111.2–112.8 for y 66–69):
  `M95 68.2C101 65.6 107 65.1 110.4 65.9L110.9 67.9C107.2 67.5 101.6 68.4 95.6 70.6Z`.
- **The far crow's feet** are shorter: `M112.2 74.7C113 74.6 113.7 74.6 114.2 74.8`. Even with its round caps
  (width .7), the stroke stays inside the edge (x ≈ 114.7–115 at y 74.5–75).
- **The cheek triangle** (the Rembrandt light, `M70 81L84 81L78 90Z`) is unchanged, as decided.

How it was tested:

- `tests/e2e-portraits.js` has two checks, each run on both the portrait and the title art (repair round: they now
  run once, and a third check measures the title art as drawn; see VA-2 below):
  1. Every point of the far brow's fill (a 0.2-unit grid) must lie inside the head. On master, 227 of 1,310 lie
     outside (17%). Now 0 of 961 do.
  2. Every sample of the crow's feet, moved half the stroke width in four directions, must lie inside the head. On
     master, 23 of 44 lie outside. Now 0 of 21 do.
- Renders in game: the 168 px portrait (DSF 1 and 2), 96 px on the phone, and the title art at 440 px (DSF 1 and
  2) and 240 px (phone), at 1:1 and magnified. The brow and the wrinkle end at the edge of the skull, and the brow
  keeps its weight.

### ART-6 Latot: full-frame scanlines made a striped square on the UI

The fault: `<rect width="160" height="160" fill="url(#…sl)"/>` covered the whole frame. Behind the portrait, the
dimmed level UI was faintly striped inside the 168×168 box and plain outside it, with a visible edge. For example,
the edge showed on 「运行测试」 and on the backdrop's grid line. Rewop's scanlines were already masked to his figure.

What changed in `latot()`:

- **The scanlines are clipped to the projection:** his hair, face, coat and the projector beam. The coat and the
  beam got ids for this. (Repair round: this clip left the edge of the figure unstriped. A mask of everything the
  projection paints replaces it; see VA-3 below.)
- **They follow the slices that slipped.** In two slices, the hair and face are drawn moved sideways: y 70–82 by
  −6 units, and y 30–33 by −3. In those slices the scanlines are clipped to the moved hair and face instead. The
  third slice (y 118–123) holds only the collar, which lies inside the beam.
  - The scanlines are now a group (`data-part="scanlines"`) of three rects: the frame without those two slices and
    clipped to the projection, then each slice clipped to its moved shapes.
  - I first tried the verifier's single clip path. It left the front of his face bare in the slipped slice and put
    a few stripes on the background behind the slipped hair, both visible at 168 px DSF 2. The per-slice clip
    fixes both.
- The CSS drop shadow (on the whole SVG) now comes from his figure only, not also from the stripes on the empty
  frame. The verifier measured that part of the old shadow at 2 levels at most, so this changes little.

How it was tested:

- `tests/e2e-portraits.js` has one check. It draws the SVG to a transparent canvas at 320 px, once as it is and
  once without the scanline element (found by its pattern fill, so it also works on master). It counts the pixels
  the scanlines change, and how many of those lie where the drawing without them is empty. On master, 30,335 of
  59,672 changed pixels lie on the empty frame. Now 0 of 25,763 do; the check allows fewer than 50. At 640 px, the
  count went from 98,741 to 0.
- Renders in game, with the UI behind the portrait: 168 px at DSF 1 and 2, and 96 px on the phone. The striped
  square and its edge are gone: 「运行测试」 and the grid line are plain right up to the hologram.

## Regression checks: how they prove the fix

All 12 checks (14 after the repair round) are in the `construction` section of `tests/e2e-portraits.js`. They
measure the drawings' own geometry (`isPointInFill`, `getPointAtLength` on the shapes in the page) or, for Latot,
pixels from the SVG drawn to a canvas. The suite needs `node build.js` first, like the other browser tests.
`SPICE_DIST=<file>` runs it against another build.

- **On this branch:** all 63 checks of `tests/e2e-portraits.js` pass, 51 old and 12 new.
- **On master** (`SPICE_DIST` pointing at a master build): all 12 new checks fail. Some fail only because a hook
  is missing.
- **On master plus hooks:** this scratch build has master's shapes and only the test hooks added. All 12 checks
  still fail on the geometry, with the master values quoted above. The other 51 checks pass.

The builds, scripts and logs are in the scratch folder, `/home/user/spice-stage/v11/fix-out/art/r2/`:

- `before.html` (master 49c5ec3) and `before-hooks.html`, with `portraits-before-hooks.js`.
- `tools/`: the render harness. `ingame.js` takes the in-game shots at every size and `quick.js` renders a
  portrait by itself. `crop.py`, `sheet.py` and `stack.py` build the sheets.
- `probe/`: the geometry probes.

## Before/after sheets

Each sheet shows every size the player sees, before and after, plus magnified crops of the fixed spot. They are in
`/home/user/spice-stage/v11/fix-out/art/r2/sheets/`:

- `xiaofu-ART-1-before-after.png`
- `delta-ART-4-before-after.png`: the portrait and the title head.
- `title-ART-2-before-after.png`
- `latot-ART-3-ART-6-before-after.png`: the face, plus the box over the UI.

## Test runs

The full set ran on the final tree after `node build.js`, one suite after another. The machine has 4 shared CPUs;
the load average was 4.5 at the start and 6.6–10.6 during the browser suites. No suite was slow enough to repeat.

| Suite | Result | Time |
| --- | --- | --- |
| `node --test tests/` | 187 pass, 0 fail | 1.7 s |
| `node tests/e2e.js` | 327 passed, 0 failed | 137 s |
| `node tests/e2e-dialogue.js` | 123 passed, 0 failed | 35 s |
| `node tests/e2e-hints-gate.js` | 294 passed, 0 failed | 45 s |
| `node tests/e2e-hints-ui.js` | 114 passed, 0 failed | 46 s |
| `node tests/e2e-portraits.js` | 63 passed, 0 failed | 28 s |
| `node tests/e2e-textpack.js` | 107 passed, 0 failed | 38 s |
| `node tests/e2e-transition.js` | 46 passed, 0 failed | 31 s |

The logs are in `/home/user/spice-stage/v11/fix-out/art/r2/logs/`.

## Left, and why

- **ART-3 "cap":** the flat top of the shading block on Latot's head is unchanged. The verifier called it weak and a
  matter of taste, and the lead said to skip it.
- **ART-4 cheek triangle:** Δ's Rembrandt light is unchanged. It is intended.
- **ART-5 (Rewop's afro) and ART-7 (the phone card covering the bottom 12 px of the 96 px portrait):** refuted by
  the verifier, so I left them alone.
- **`docs/NOTES-v11-portraits.md` is out of date in one place.** It says Latot's moustache "was toned down so it
  no longer reads as teeth", which is only true after this round. I did not edit that file, because this round
  owns only `src/portraits.js`. This file records the change.
- **Taste points the player may want to judge:**
  - Latot's moustache now hangs a little in front of his lip, as a drooping moustache does in profile.
  - 小伏's afro now comes down over her temple to her ear, behind her cheek.
  - Δ's far arm is no longer drawn in the title art, because it is behind his body.

## Repair round

A verifier checked this branch at 02ca17e:

- ART-1, ART-2, ART-3, ART-4 and ART-6 are fixed.
- ART-5 and ART-7 were rightly left alone, because they were refuted.
- It found three new problems, all nits: VA-1, VA-2 and VA-3.

This round fixes VA-2 and VA-3 and answers VA-1. It undoes none of the first round's fixes.

| Item | Problem | Status | Commits |
| --- | --- | --- | --- |
| VA-3 | Latot's scanline clip left the edge of his figure unstriped | fixed | a4edead, b476535 (a test comment) |
| VA-2 | The title half of the ART-4 check only repeated the portrait half | fixed | 57acc75 |
| VA-1 | A test file and these notes changed, outside `src/portraits.js` | answered; no code change | – |
| ART-5, ART-7 | Refuted in the art review | left, as before | – |

### VA-3 Latot: the scanline clip left the edge of his figure unstriped

The fault: ART-6 clipped the scanlines to his hair, face, coat and beam. A clip path uses only the fill of its
shapes, so every part of him that reaches past those fills lost its stripes. `r3/probe/parts.js` measures each part
at 10 px per unit: what it paints through all four copies of the figure (the masked image and the three slipped
slices, without the glow), and how much of that gets no scanline.

| Part | Paints (square units) | No stripes on 02ca17e | No stripes now |
| --- | --- | --- | --- |
| hair: its outline stroke (1.1 units wide) sticks out by half its width | 6,770.0 | 153.0 | 0 |
| stray hairs | 85.6 | 72.1 | 0 |
| coat: its outline (1) | 2,221.1 | 28.1 | 0 |
| moustache: its front tip, in front of his face | 144.4 | 21.3 | 0 |
| face outline (1.1) | 159.2 | 19.8 | 0 |
| ear: its outline (.9) | 120.7 | 3.1 | 0 |
| spectacles | 81.2 | 0 | 0 |

The parts overlap. In all, 290 square units of the figure had no stripes. Magnified, the moustache tip was a smooth
pale wedge in front of his striped face (`r3/shots/big-head-moustache.png`). The verifier also named the lens. His
spectacles lost no stripes, because they lie inside the fills of his face and hair.

What changed in `latot()`:

- **One masked rect.** The scanlines are one rect, `data-part="scanlines"`, with the stripe pattern. A mask, `sm`,
  replaces the three clipped rects. The clip paths `sc`, `s1` and `s3` are gone.
- **The mask is what the projection paints.** It holds the beam and `sv`, a white silhouette of the figure. `sv`
  draws the shapes that reach the figure's edge, each with the stroke, joins and caps it has in the figure:
  - the hair (fill, and stroke 1.1) and the face's fill;
  - the face's outline (1.1), the ear (.9) and the coat (1);
  - the moustache (fill only) and the stray hairs (.8).

  The rest of the figure lies inside these shapes. Unlike a clip path, a mask includes the strokes.
- **It follows the slipped slices.** Like the image, `sv` is drawn whole outside the three slices. Inside each
  slice, it moves with the slice (−6, +5 and −3 units). `nb` is the frame minus the slices (y 30–33, 70–82 and
  118–123).
- **One source for each shape.** The figure and `sv` draw the same paths, which are now constants in `latot()`:
  `outline`, `ear`, `coat`, `stray`, `moustache` and `beam`. An edit to one of them reaches both. The coat and the
  beam no longer need the test ids `-co` and `-bp`, so those are gone.
- **The drawing is unchanged.** I compared the SVG text with 02ca17e's, id numbers aside:
  - the figure group, the beam and everything drawn after the defs are the same, apart from those two ids and the
    scanline element;
  - the other portraits and the title art are identical.

  Latot's SVG grew from 8,884 B to 9,899 B (the limit is 14 KB).

Earlier versions of the mask fell short in three ways:

- Stroking the whole closed face path striped about 1.7 square units of empty frame below the ear and behind the jaw.
  The figure draws no outline there. `sv` now strokes the face's own outline path.
- Without the ear, 1 square unit of the ear's stroke stayed bare.
- With round joins on every shape, the mitred corners of the coat, hair and ear stuck out past the silhouette. `sv`
  now uses the figure's own helpers and attributes.

How it was tested:

- **Coverage** (`r3/probe/cover.js`, 10 px per unit). It compares what the projection paints (the beam, the image
  and the noise, without the glow) with where the scanlines lie (drawn alone, with a solid pattern).
  - Painted but not striped: 290.3 square units on 02ca17e, 0 now.
  - Striped at half strength or more where nothing is painted: 0 pixels on 02ca17e and 0 now. Master stripes the
    whole frame, so it has 1,421,319 such pixels.
- **In game** (`r3/probe/ab.js`), on Latot's line in mos-5, at 168 px DSF 1, 168 px DSF 2 and 96 px on the phone.
  - It takes four captures of the portrait box with 60 px around it: as it is, without the scanlines, without the
    portrait, and without the scanlines and the drop shadow.
  - It counts the UI pixels more than 3 px from his figure that the scanlines change by 3 levels or more: master
    6,174 / 24,444 / 15,204; 02ca17e 0 / 0 / 0; now 0 / 0 / 0.
  - The largest change there is 19 / 20 / 16 levels on master. On 02ca17e and now it is at most 2.
  - Pixels on him that the stripes change: 7,758 / 23,633 / 17,513 on 02ca17e, and 8,147 / 24,614 / 18,292 now.
- **New check** in `tests/e2e-portraits.js`: "his scanlines cover all of the projection". At 4 px per unit, every
  pixel that the projection paints at 25% or more must get some scanline. The check lets 19 stray pixels through.
  - Now 0 of 80,384 pixels are bare.
  - On 02ca17e, 4,017 are bare, so the check fails there.
  - Master, with the test hooks added, passes this check, because its stripes cover the whole frame. It fails the
    ART-6 check instead: 30,335 of the 59,672 pixels its stripes change lie on empty frame.
- **Renders.** I looked at each of these, at 1:1 and magnified:
  - in game: 168 px (DSF 1 and 2), 96 px on the phone, and the 56 px 任务 face (DSF 1, 2 and 3);
  - the drawing alone at 20 px per unit.

  The moustache tip, the outlines and the stray hairs are now striped like the rest of him, as on master. The UI
  around him stays plain. The title art is identical to 02ca17e's, so its renders at 440 and 240 px are unchanged.
- **Browsers.** Only Chromium is installed here, so Firefox and Safari are untested. The file already uses masks in
  user space and `<use>` inside masks: the rim masks, and Rewop's mask, which uses a group. One construct is new: a
  `clip-path` on a group inside a mask.
- **Sheet:** `/home/user/spice-stage/v11/fix-out/art/r3/sheets/latot-VA3-before-after.png`. It shows master,
  02ca17e and this round in game at every size, magnified crops of the moustache tip, the stray hairs and the coat,
  and the coverage maps.

### VA-2 the ART-4 check: its title half only repeated the portrait half

The fault: the check tested the far brow and crow's feet with `isPointInFill`, in each element's own units. The title
art draws the same `deltaHead()` inside a mirrored group, so in those units its head is the portrait's head. The
title numbers therefore always equalled the portrait's. A fault in the title alone would pass, for example a brow
drawn out of step with the mirrored head.

What changed in `tests/e2e-portraits.js` (the construction section):

- **The two shape checks run once**, in the head's own units: the brow's fill points and the crow's-feet samples.
  Their numbers are unchanged: 0 of 961 and 0 of 21 lie outside.
- **A new check measures each drawing as drawn.**
  - In the portrait and in the title art, it draws the area around the far temple at 20 px per unit, with and
    without the far brow and crow's feet.
  - It maps every pixel they change back into the head's units, through the transforms on the page
    (`getScreenCTM`). It uses the head's `<use>` as drawn, not the one in its clip path.
  - Each changed pixel must lie on the head or within half a unit of its edge.
- **Animations are frozen while it measures.** `.delta-idle` breathes with a CSS transform. `getScreenCTM` includes
  that transform, but the canvas render does not. Mid-breath, it moved the measured box by 4 units.
- **New helpers** in the test's `GEO`: `toRoot`, `rasterBox`, and `pixels`, which `raster` now shares.

How it was tested:

- **Now:** the brow and crow's feet change 16,482 pixels in the portrait and 16,485 in the title. None lie outside
  the head.
- **A mutant build** (`r3/mutant-titlebrow.html`) draws the title's far brow 3 units out of step with its mirrored
  head and leaves the portrait alone.
  - The new check fails on the title: 1,785 pixels lie outside the head, 1,326 of them by more than half a unit.
  - The portrait stays at 0.
  - The old check passed this build: its title half read 961 / 0, the same as the portrait.
- **Master's shapes, with the hooks added:** the new check fails on both drawings. 3,673 pixels in the portrait and
  3,677 in the title lie more than half a unit outside.

### VA-1: two files changed outside `src/portraits.js`

No code change. The brief gives this group `src/portraits.js` only. Its general rules also ask for a regression
check in the matching test suite for every fixed bug, and this round's brief asks for this section in this file. The
two other files are those:

- the `construction` section of `tests/e2e-portraits.js`, the portraits suite;
- this notes file.

The section is self-contained: it has its own helpers (`GEO`) and its own function, `construction()`. The lead can
keep it there or move it to a file of its own. This round adds two checks to it, one for VA-2 and one for VA-3, for
the same reason. No other v11 branch changes either file, so neither should conflict in a merge.

### Test runs (repair round)

The full set ran on b476535 after `node build.js`, one suite after another, from 13:58 to 14:03 UTC. The machine has
4 shared CPUs; the load average was 0.17 at the start and 0.84–1.41 after each browser suite. No suite was slow
enough to repeat. A run on 57acc75, before the comment-only commit b476535, gave the same counts.

| Suite | Result | Time |
| --- | --- | --- |
| `node --test tests/` | 187 pass, 0 fail | 0.9 s |
| `node tests/e2e.js` | 327 passed, 0 failed | 118 s |
| `node tests/e2e-dialogue.js` | 123 passed, 0 failed | 28 s |
| `node tests/e2e-hints-gate.js` | 294 passed, 0 failed | 35 s |
| `node tests/e2e-hints-ui.js` | 114 passed, 0 failed | 35 s |
| `node tests/e2e-portraits.js` | 65 passed, 0 failed (63 in the first round) | 14 s |
| `node tests/e2e-textpack.js` | 107 passed, 0 failed | 18 s |
| `node tests/e2e-transition.js` | 46 passed, 0 failed | 24 s |

The logs are in `/home/user/spice-stage/v11/fix-out/art/r3/logs/`, and those of the run on 57acc75 in `logs/run1/`.

### Left (repair round)

- **ART-5 and ART-7** stay as they are. The art review refuted them, and the verifier agreed that leaving them was
  right.
- **`docs/NOTES-v11-portraits.md`** still says that Latot's moustache "was toned down so it no longer reads as
  teeth". That is only true since this group's ART-3 fix. This group owns only `src/portraits.js`, so that file is
  unchanged; this file records the change.
- **Firefox and Safari** are untested, here as in the first round. Only Chromium is installed.

The scratch folder for this round is `/home/user/spice-stage/v11/fix-out/art/r3/`:

- `probe/cover.js` (coverage), `probe/parts.js` (coverage per part) and `probe/ab.js` (the UI in game).
- `tools/swap.js`, which puts another `portraits.js` into a built game.
- The builds: `head-02ca17e.html`, `repair-final.html`, `mutant-titlebrow.html` and `master-hooks-swap.html`.
- `shots/`, `sheets/` and `logs/`.
