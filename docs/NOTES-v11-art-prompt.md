# NOTES v1.1: art prompt (改绘提示词 and reference art)

> v1.2: the in-game import, export and mirror described here are gone. Text comes only from text/story.zh-CN.json and pictures only from art/<slot>.<ext>, both at build time. See docs/NOTES-v12-files.md.

The player's request (verbatim): 「立绘是图片还是什么格式？可以分离出去么？如果可以的话把立绘也分离出来，然后写一个prompt，我让其它AI接手」

Earlier words from the player about the cast: 「德尔塔看着太像人类，他应该就是一个机器人的样子。小伏需要更漂亮一点，而且也要看上去更年轻一点。Rewop也需要更机械，更有威权感。」 Latot was not mentioned, so his design stays. For v1.0 the player also said 「现在的人物形象比较卡通，可以稍微画得好看一点」.

The answer to the first question: the built-in portraits are not image files. They are SVG strings drawn in code (`src/portraits.js`) and animated by `src/styles/portraits.css` and `src/style.css`. This branch separates them out as files (`art/reference/`) and writes the prompt another AI works from. The game side of the art pack (设置 → 立绘, imports, `art/<slot>.<ext>` in the build) is on branch `v11-art-pack`; this branch writes to its spec and changes none of its code. No new art is drawn here: the player drives the redraw.

## What I made

| File | What it is |
| --- | --- |
| `art/PROMPT-portraits.md` | The redraw brief, in Chinese, for image AIs and SVG-writing chat AIs. The game exports it with 「导出改绘提示词」. |
| `art/README.md` | For the player, in Chinese, laid out like `text/README.md`. |
| `art/reference/*.png` | The built-in v1.1 art: 1024×1024 RGBA for `delta xiaofu rewop latot order`, 1024×1216 for `title` (the 320:380 viewBox). Transparent background. |
| `art/reference/*.svg` | The same art as standalone SVG files (2–15 KB each). |
| `text/PROMPT-rewrite-story.md` | The Δ cast entry now says he is a robot. Since the Review round it also flags the lines written for a human Δ, and one 改法示范 pair is swapped. |
| `docs/NOTES-v11-art-prompt.md` | This file. |

### art/PROMPT-portraits.md

Sections: 用法, 任务 (slot table, the player's words), 世界观, 画风 (one style), 角色 (each character, with ★ on the marks that must stay), 交付规格, 每张图的提示词, 用对话 AI 写 SVG, 交付前自检.

- **Slots and delivery** follow the art pack spec: square portraits of at least 512 (1024 recommended), with the eyes about 40% from the top. The figure fills 80–90% of the width and the shoulders reach the bottom edge. Δ faces right; 小伏, Rewop and Latot face left. The title is about 4:5 (1024×1280), with Δ knees-up, facing left, on a transparent background. The spec also allows a full figure; since the Review round the prompt asks for knees-up and only mentions the full figure in passing. No text, logo, watermark, frame or border. The prompt also lists the effects the game adds: Rewop's broadcast frame, Latot's hologram, the dialogue shadow and bob, and the title backdrop (since the Review round also the title's shadow and breathing). It states the in-game sizes (168/96/56 px; title up to 440/240 px) and explains how the game fits images (contained, anchored at the bottom, never cropped).
- **Prompts:** one set per image. Since the Review round each set has a Chinese block and an English block (positive description only), plus the exclusions as a Midjourney `--no` line and a Stable Diffusion Negative prompt line.
  - Measured with `count-prompts.js` after the Review round: Chinese 287–318 characters (280–311 CJK), English 108–117 words; `order` is 178 characters and 76 words. Before it: Chinese 245–263 characters, English 115–124 words, `order` 165 and 84.
  - They avoid the names Δ and LEG, so the image model does not paint letters.
- **How to use them:**
  - which prompt suits which tool;
  - Midjourney `--niji --ar 1:1` / `--ar 4:5` and `--no`;
  - Stable Diffusion size and the Negative prompt field;
  - the exclusions: one Midjourney line and one Negative prompt line per image (until the Review round, shared negative lists plus extra negatives per slot);
  - the background: plain #0b1020 by default; ChatGPT is asked for transparency; Rewop, Latot and the title are cut out (until the Review round, "transparent, else #0b1020" in every prompt);
  - consistency: draw Δ first, then use that image as the reference. ChatGPT, Gemini and 豆包 take it as an attachment; Midjourney uses `--sref`; 即梦 and 通义万相 use 参考图; Stable Diffusion uses IP-Adapter.
- **SVG rules:**
  - Root and size: `xmlns` is required (without it `<img>` shows nothing in Chromium); viewBox `0 0 160 160` for portraits and `0 0 320 380` for the title; the composition is given in viewBox coordinates.
  - Size: the game's limit is 200 KB. The prompt asks for under 60 KB so that the answer is not cut off. Until the Review round it gave 60 KB as the limit.
  - Not allowed: `<script>`, `on*` attributes, `<foreignObject>`, `<text>` and `<animate>`. `<image>` only with a `data:` URL, and no external references.
  - Ids that start with the slot name are recommended (until the Review round this was a rule).
  - Animation only in the file's own `<style>`, inside `@media (prefers-reduced-motion: no-preference)`. The still picture must be right on its own: for example, blink eyelids are hidden by default.
  - Which reference files to attach, with a warning that they show the old look.
- **Self-check:** ticks for every image, plus SVG ticks.

### Style decision

One style for the whole cast: **polished anime game standing art** (精致的二次元游戏立绘, the look of visual-novel and mobile-game character art).

- **How it looks:** natural proportions, clean lines, soft cel shading in two or three tones.
- **Light:** a warm amber key light from the front and a cool cyan rim light from behind. Rewop is the one exception: cold white key, magenta rim.
- **Palette:** a deep navy base, with each character carrying their own name colour. Latot is the exception: the game adds his green.
- **Robots:** drawn the anime-mecha way, with worn, repainted metal but the same clean line and cel shading.
- **Silhouettes:** they must still read at 56 px: the triangle head, the big afro, the sphere head and the white hair.

Why this style:
- **One style covers both kinds of character.** It draws a pretty, clearly young girl (小伏) and plainly mechanical characters (Δ, Rewop) equally well, because anime mecha design is a mature tradition. A realistic or painterly style would make 小伏 look older, and a flat vector style would keep Δ cartoonish.
- **The tools know it.** The tools the player is likely to use (豆包, 即梦, 通义万相, ChatGPT, Gemini, Midjourney niji) handle 二次元立绘 and "anime game portrait" well, so results stay consistent across tools and across the four characters.
- **It avoids both earlier failure modes:** chibi or mascot (the v1.0 complaint 「比较卡通」), and photorealism or 3D, which clashes with the neon UI and drifts from one image to the next.
- **It matches the game.** The light and palette come from the game's own tokens: amber #ffb627, cyan #39e6ff, magenta #ff4fd8, green #3dff9a, and the dark navy background (#070b18 in the UI; #0b1020 is the plain background the prompts ask for). They also come from the current art, so new images sit in the same UI.

### The characters in the prompt

Each design is offered as a suggestion; the AI may design within it, but the ★ marks must stay.

- **Δ:**
  - ★ A robot with a triangular head, apex up. The head is bald metal, which keeps 「秃头三角形」 and 「……因为你是秃的。」 working.
  - ★ No skin and no human nose or mouth. The eyes are two amber optics in a narrow visor under a heavy brow plate, with a speaker grille for a mouth.
  - An old military robot: worn, repainted steel-blue plates and a weld scar.
  - ★ A navy greatcoat with brass buttons; ★ empty shoulder boards, with two small holes where the stars were (he lost his rank); a faded ribbon bar. The image prompts say only "plain shoulder boards" and exclude stars.
  - A neck of metal rings and cables, so the bust reads as a machine and not as a man in a helmet (added in the Review round).
  - ★ A battery gauge on the chest with only a few bars left: he lives on the old LEG batteries.
- **小伏:**
  - Looks 15–16, prettier and younger than now.
  - ★ The big violet-black afro with cyan sparks, ★ storm goggles, ★ an amber lightning earring, ★ a navy windbreaker with cyan reflective stripes, zipped to the collarbone over a crew-neck T-shirt, and ★ a small storm meter clipped to her shoulder strap.
  - Modest, age-appropriate clothes and pose. The xiaofu exclusions are "mature woman, cleavage, bare shoulders, revealing clothes, lingerie, swimsuit, suggestive pose, heavy makeup, nsfw".
  - The whole afro must be inside the picture; her eyes may sit lower than 40% to make room.
- **Rewop:**
  - More machine than man. ★ His face is mostly black metal plates with one magenta lens; only his mouth and chin are human.
  - ★ His "afro" is a perfect sphere of metal filaments and antennae.
  - Cables run into a stiff high collar; ★ black uniform with magenta piping and a round eye badge.
  - Drawn from a low angle with a practised smile. The game draws his broadcast frame, so the image must not.
- **Latot:** his design is unchanged, painted in ordinary colours. The game adds the green hologram.

## What I checked

Scratch scripts and images are in `/home/user/spice-stage/v11/fix-out/art-prompt/` (outside the repo). `run-all.sh` runs them all.

- **Reference export** (`export-ref.js`):
  - PNG: a Chromium page loads the game's own CSS (`style.css` and `src/styles/*.css`), with animations off and a transparent page. The renders are then re-saved losslessly (`optimize-png.py` asserts identical pixels).
  - SVG: each SVG gets its own `<style>`. The static rules sit outside the media query (`.pt-blink{opacity:0}`; until the Review round also `.bolt{opacity:0}` in the title). The motion sits inside `@media (prefers-reduced-motion: no-preference)`.
  - Ids are renamed `ptN-` → `<slot>-` and `data-part` attributes are dropped. A top comment says that this is the old look and what the new one must change.
  - Since the Review round the title reference is the figure alone, without the game's backdrop, as in the art pack's own export (cb7d961).
- **SVG rules** (`check-svg.py`): all six reference SVGs pass the rules the prompt sets (xmlns, viewBox, ≤60 KB, banned tags, `on*`, external references, id prefix, animation only inside the media query).
- **Pixel comparisons** (`compare.js`, `compare2.js`, `diff.py`):

  | Check | What was compared | Result |
  | --- | --- | --- |
  | A | Standalone SVG opened directly with reduced motion, against the PNG | max difference 0 for all six |
  | B2 | Standalone SVG against the in-game rendering, both paused at t=0 | max 0 |
  | C2 | Through `<img>` with the motion block stripped, against the PNG | max ≤1 |
  | D | The SVG with its `<style>` removed, against the PNG | delta 207, xiaofu 230, title 190 (the eyelids show; 255 in the first round, when the title still had the bolts); rewop, latot and order identical |

  D shows the embedded static rules are needed.
- **Viewed by eye** (first round): all six PNGs, raw and composited on the game background and on white. The eyes are open, the bolts hidden, and the look matches the game.
- **Integration with the art-pack branch**, first round (read-only: `git archive v11-art-pack` at 6896ed3 into the scratch folder, with this branch's `art/` copied in). The Review round repeats it at cb7d961:
  - Build: `node build.js` gave no notes (`reference/`, `README.md` and the prompt are not taken as slot files) and built 728.0 KiB.
  - Prompt export: `SPICE.ART_PROMPT` equals `art/PROMPT-portraits.md`, and 「导出改绘提示词」 downloads `PROMPT-portraits.md` byte for byte (`integ-check.js`).
  - The README's phone walk-through, at 390×844 (`integ-import.js`):
    - importing `IMG_1234.png` asks for a slot (「请先给图片选一个位置。」);
    - choosing 小伏 under 用在, then 「使用这张图片」, applies it;
    - after that the slot row shows 「镜像」 and 「恢复内置」, and 「恢复全部内置」 appears;
    - no page errors. Screenshots: `integ-settings.png`, `integ-import-phone.png`, `integ-after-phone.png`.
- **This branch, first round:** `node build.js` built `dist/SPICE-MVP.html` (643.7 KiB; this branch has no art-pack code, so `art/` is not read here). `node --test tests/`: 207 tests, 207 pass, 0 fail.

## Story lines that read oddly for a robot Δ (not changed)

`text/story.zh-CN.json` is unchanged. In `text/PROMPT-rewrite-story.md`, only the Δ entry changed (and, in the Review round, one 改法示范 pair):
- Was: 秃头三角形人（秃是自己剃的，三角形是天生的），前将军，玩家视角。
- First round: 秃头三角形机器人（脑袋是光秃秃的金属三角形），前将军，玩家视角。不吃东西，靠那箱旧 LEG 电池活着。
- Now (Review round): 秃头三角形机器人（脑袋是光秃秃的金属三角形），前将军，玩家视角。靠那箱旧 LEG 电池活着。 「不吃东西」 was an invented fact, and it clashed with the riceball thread that 必须保留 keeps. A new bullet under the entry points the rewriting model to the gate-1 line below.

Nothing else in the prompt says he is human. `tests/prompt.test.js` passes.

Lines that read oddly:
- `gate-1.before[3]` delta 「秃是我自己选的。三角形才是天生的。」 A robot never had hair to choose to lose, and 天生 means born. It can stand as deadpan ("built that way"), but it is the line the old cast entry came from. Since the Review round the rewrite prompt names it: keep the bald joke, in words that fit a robot.
- `gate-4.after[3]` xiaofu 「我去买早饭，顺路把或门要回来。给你带个三角饭团？」 She offers food to a robot. Whether Δ eats is the player's call.
- `gate-4.after[4]` delta 「……带两个。」 This reads as Δ eating. It could be read as both riceballs being for her, but `gate-7` then contradicts that. The line is a kept gag (必须保留, 三角饭团 thread).
- `gate-5.before[0]` narrator 「（小伏拎回两个饭团、一盒或门。）」 Neutral, but it is the middle station of the same thread.
- `gate-7.before[2]` delta 「自动医疗还会顺手量心率、称体重，连你给我买了几个饭团都报上去。」 「你给我买了几个饭团」 says she buys food for him.
- `tiers.adder.intro[2–3]` xiaofu 「电池到底几节？我数了三遍，三个答案。」 / delta 「那就造一台不会数错的机器。」 Δ is a machine himself and could count them. Mild; it can be read as a joke.
- `mos-1.after[3]` delta 「图是给人看的，网表是给机器看的。」 Mild: he is the machine.
- `epilogue[5]` delta 「可一根根手工接线，太慢了。得有件工具：不动烙铁，也能把电路算明白。」 Mild: a machine wants a tool to compute.
- Prompt only, not story: the 改法示范 pair 「你手在抖。」→「冷。」 read as human. The Review round replaced it with 小伏「你一晚上没动了。」Δ「我想起了一些过去的事。」→ 小伏「你一晚上没动了。」Δ「省电。」

Lines that still work, or gain meaning, with a robot Δ:
- **Baldness:** `prologue[7]` 「一个秃头三角形」; `gate-1.before[1–2]` 「我从来没有这个烦恼。」「……因为你是秃的。」
- **The batteries are now his life:**
  - 「别碰那箱电池」 (`prologue[9]`) and 「别碰电池」 (`gate-6.after[1]`)
  - `mos-3.before[4]` (a low-battery lamp for his box)
  - `mos-4.before[0]` 「这箱电池撑不过下一个雷雨季」
  - `tiers.adder.outro[2]` 「才六节？！难怪你天天喊“别碰”！」
  - `epilogue[2]` 「电池总有用完的一天。」
- **His design:** `gate-2.after[3]` 「那个小小的电池图标……它让人自由。」 now matches the battery gauge on his chest.
- **Fine as they are:** 「Δ 叔」 still works as a nickname. `prologue[4]` 「代价：官司输了，军装没了。」 works with the coat as drawn (see open issues).

## Open issues

- **Reduced motion inside `<img>`.** Under Playwright's Chromium emulation, an SVG shown through `<img>` did not see the page's emulated `prefers-reduced-motion: reduce`: its own `no-preference` block still ran. The same file opened directly obeyed the emulation. I have not checked this with a real OS setting. If it holds there, animated SVG imports keep moving for players who asked for reduced motion. This is for the art-pack side: it could pause or strip animation for those players.
- **The game's help text conflicts with the prompt about reference images.** Still open at cb7d961 (`src/artpack.js:615` and `:736`): the 设置 → 立绘 help and the export note say to give both the prompt and the reference images to the image model. The references show the old look (Δ as a human). `art/PROMPT-portraits.md` and `art/README.md` say that image AIs get no reference images (since the Review round, Latot's neither) and SVG-writing AIs do. The art-pack owner can fix it with the strings in the Review round.
- **Does Δ eat? (was: the 三角饭团 thread against 不吃东西).** The Review round dropped 「不吃东西」, so the rewrite prompt no longer contradicts the riceball gag in 必须保留 (`gate-4` 「……带两个。」 → `gate-5` two riceballs → `gate-7` 「你给我买了几个饭团」). Whether a robot Δ eats is still a canon call for the player. If he does not, change the 必须保留 line in the same edit, so that it says whom the riceballs are for.
- **「军装没了」 and the greatcoat.** The prompt keeps the v1.1 design: an old navy greatcoat with the stars removed from the shoulder boards. If the player reads 「军装没了」 literally, drop the coat from the prompt.
- **The reference SVGs contain things the new art must not.** `rewop.svg` has the broadcast frame (rings, scanlines, viewfinder, REC dot) and `latot.svg` the green hologram. Comments in the files mark these. The in-game export has no comments, so since the Review round the prompt says how to recognise them without comments. An SVG model may still copy them. `title.svg` no longer has the title backdrop: it is the figure alone, as in the art pack's export.
- **The README follows the art-pack UI as it is now.** `art/README.md` describes the in-game flow from the spec. Its words (用在, 使用这张图片, 镜像, 恢复内置, 恢复全部内置 with its second press, 没有开始下载？显示文本) match the art-pack branch at cb7d961 (checked in the Review round). If that UI changes before merge, 办法一 and the phone steps may need a touch.

## Review round

A review of f27033c listed 30 findings: 8 major, 11 minor and 11 nits. This round fixes all 30 on this branch. Two of them, XBRANCH-HELP and REF-SVG-COMMENTS, also need a change on `v11-art-pack`, which this branch does not touch. Those requests are listed below, with one new one: the zip's README.txt says too little about transparent backgrounds.

Meanwhile `v11-art-pack` moved from efd8912 to cb7d961, and this round writes to the newer version:
- The game now shows the title figure whole, with no fade (its N2).
- Its 「导出参考图」 now draws the title figure without the backdrop (its N3).

Files changed: `art/PROMPT-portraits.md`, `art/README.md`, `art/reference/*.svg` (all six), `art/reference/title.png`, `text/PROMPT-rewrite-story.md` and this file. The scratch scripts are in `/home/user/spice-stage/v11/fix-out/art-prompt/review-round/`.

### Finding by finding

| Finding | What changed |
| --- | --- |
| STORY-1 (major) | `text/PROMPT-rewrite-story.md`: 「不吃东西，」 is gone from the Δ entry, as proposed. The 必须保留 riceball line is unchanged. Whether Δ eats is left to the player (open issues). |
| PROMPT-NEG (major) | The English prompts now describe only what to draw. Under each one is a 「Midjourney」 line (`--niji --ar … --no …`) and a 「Negative prompt」 line. 「怎么用」 explains that these two tools draw the words they are told to avoid. The shared negative lists are gone. Chinese tools with a 反向提示词 field may take the Chinese prompt's last 「不要……」 sentence. |
| PROMPT-TITLE-NEG (major) | The title's exclusions are "background emblem, circuit board background, lightning bolts, halo, floor, cast shadow", with no bare "triangle" or "glow". The positive prompt asks for a plain background with nothing behind him. |
| PROMPT-BG (major) | Every Chinese prompt now ends with a plain-background sentence: 「纯色深藏青背景（#0b1020），没有图案和渐变。」 Every English prompt ends with "plain flat dark navy background." 「怎么用」 adds two things. ChatGPT users swap that sentence for 「透明背景，输出 PNG」. With other tools, Rewop, Latot and the title are cut out after drawing (「抠图」「去背景」, saved as PNG). The same steps are in the README: the tool list, the phone walk-through and the FAQ. |
| XBRANCH-HELP (major) | The prompt now opens with a bold line: 「用出图 AI：只复制下面「每张图的提示词」里的一段，一次一张；不要附旧参考图（旧图里的 Δ 还是人）。旧参考图只给写 SVG 的 AI 用。」 README step 1 says the same: 「不管游戏里的说明怎么写，出图 AI 都不要附参考图」. The game's own two strings are requests 1 and 2 below. |
| README-LATOT-REF (major) | Latot no longer gets an exception. 「Latot 也只发文字」, with the review's reason (the old picture is the green hologram). |
| README-WATERMARK (major) | The phone steps (step 5), the tool list and a new FAQ entry now cover the marks. Gemini, 豆包, 即梦 and 通义万相 often put a small mark or 「AI生成」 in a corner when the picture is saved, and regenerating does not remove it. The README gives three ways round it: the app's own no-watermark download where there is one; the cut-out that Rewop, Latot and the title need anyway; or drawing with ChatGPT or Midjourney, which usually add no mark. The self-check has a tick for it. The README differs from the review's wording in one way, explained below. |
| SAFETY-XIAOFU (major) | Her ★ line and both of her prompts now read 「拉链拉到锁骨，立领，领口露出一点圆领 T 恤」 / "zipped up to the collarbone, crew-neck T-shirt at the neck", plus "modest everyday clothes". "youthful" is gone. Every English prompt says "Square head-and-shoulders portrait" instead of "bust". Her exclusions add "cleavage, bare shoulders, lingerie, swimsuit". Her prompts also lost "who chases lightning" and "storm", so that no storm scenery is painted behind her. |
| REF-SVG-COMMENTS (minor) | The SVG section now says how to recognise the effect layers in the in-game export, which has no comments. rewop.svg: the magenta rings and lines behind him; the last layers (stripes, four magenta corners, the red dot). latot.svg: all green, the beam, the slipped slices, the noise block over the eyes, the stripes, two corners and a barcode. The README says that the exported SVGs have no comments and that the zip carries a README.txt. The art-pack side is request 4. |
| REF-COMPOSITION (minor) | All six reference SVG headers now say 「只作参考（大小、服装、画法；构图以 art/PROMPT-portraits.md 为准）」. The SVG section and the README say that the old composition differs: the eyes sit at about 47% for Δ and 54% for 小伏 (my measurement; the review had 46% and 53%), and the hair of 小伏 and Rewop runs off the top edge. Composition comes from the coordinates in 「写法」. |
| XIAOFU-FRAMING (minor) | Her section, both of her prompts, the SVG coordinates (eyes down to y≈80 of 160) and the self-check now say: the whole afro is inside the picture, with a little room above it. If it does not fit, she is drawn smaller and her eyes may sit at about half the height. This rule is stated to win over the 40% rule. |
| BG-REWOP-LATOT (minor) | 交付规格 has a bold rule: Rewop, Latot and the title must be transparent. The 用法 bullets, the README's slot table, the FAQ and the self-check repeat it, with the reason: a scanlined box, a green tile, or a title that covers the backdrop. |
| STYLE-REF-WORDING (minor) | The sentence is now 「这是风格参考：画一张新图，不要改这张图；画风、线条和上色跟它一致，人物和光按下面写的画。」, as proposed. The title gets its own: 「这是角色参考：画一张新图，画同一个机器人，不要改这张图。」 |
| PHONE-PATH (minor) | A bold line and five short 用法 bullets open the prompt: which block goes to which tool, 豆包's 「图像生成」, the ratio (title 4:5, else 3:4), importing, and SVG. Every Chinese prompt starts with 「画一张图：」. README step 2 explains how to open the file on a phone: WPS or a text viewer, or the game's 「没有开始下载？显示文本」. It also says to copy from 「画一张图：」 to 「边框。」. Step 3 gives 豆包's 「图像生成」 and 1:1. A last paragraph covers the cut-out and the title ratio. |
| SVG-ACCEPT (minor) | The SVG rules now ask for one code block from `<svg` to `</svg>`, and a downloadable file where the AI can give one. They add XML validity: no `&nbsp;`, `&` written as `&amp;`, no `--` in comments. The README explains how to save the answer as UTF-8 on a computer and on a phone. Its FAQ quotes the game's four refusals: 「这不是图片文件」, 「这个 SVG 打不开，文件可能已损坏」, 「超过 200 KB 的上限」 and 「不是 UTF-8 编码」. The SVG self-check has ticks for the first line and for XML validity. |
| DELTA-STARS (minor) | The brief says the shoulder boards are empty, with two small round holes. The image prompts say 「空肩章上只有两个小圆孔」 / "plain shoulder boards". "stars, rank insignia" is excluded for delta and the title. The self-check says 「空肩章（没有星）」. |
| DELTA-HUMAN-WORDS (minor) | The image prompts now describe 「纯机械的老式军用机器人」 / "fully mechanical", with a "smooth steel triangular head, apex up" and 「脖子是金属环和线缆」 / "neck of metal rings and cables". "bald", "temple" and "deadpan" are gone. The brief adds the weld seam on the side of the head, expression through the optics and shutters, and the mechanical neck (「一看就是机器，不是戴头盔的人」). 「秃头三角形」 stays in the brief only. The exclusions add "human face, skin, hair, human mouth, nose". |
| REWOP-ZH (minor) | 「头发是细金属丝和天线排成的完美球形，像一个整整齐齐的爆炸头」; 「冷酷威严的赛博格高官」; 画风 says 「品红是他的名字色」. |
| TITLE-POSE (minor) | The prompts ask for knees-up only. The pose is 「跨立的姿势：挺胸站直，双手背在身后」 / "standing at parade rest, chest out, hands clasped behind his back". The English says "Vertical 4:5 image". The effects list now has the title's shadow and breathing. The review's fade line was not added, because cb7d961 no longer fades. Instead 交付规格 says the game shows the picture whole with no fade, so the figure ends in a straight cut at the bottom edge unless the art fades itself (an SVG gradient mask or a PNG alpha gradient). Drawing down to the edge is also fine. |
| LATOT-COLOUR (nit) | 画风: 「（Latot 例外：他身上不带绿色，游戏会给他加绿色全息）」. |
| SELFCHECK-JPEG (nit) | `.jpeg` added. |
| TERMS (nit) | 位置 / 位置名 throughout; 槽位 is gone from both files (the lint checks it). |
| README-BUTTONS (nit) | 「镜像」 shows on a slot that uses a new picture. 「恢复内置」 shows only after an import, and on a packed slot it goes back to the packed picture. 「恢复全部内置」 needs two presses. This matches cb7d961 in the browser. |
| SVG-LIMITS (nit) | 「游戏的上限是 200 KB。写在 60 KB 以内，回答不容易写到一半断掉」. The id prefix is a recommendation (「id 最好以位置名开头」) and no longer a self-check item. |
| SD-SIZE (nit) | The title is 896×1152. |
| ORDER-TEXT (nit) | 「夹着一张米白色的纸，纸上只有几道灰色横线」 / "an off-white sheet with a few grey ruled lines", with "writing, words" excluded. |
| VN-STYLE (nit) | The English says "anime game character art", and the brief says 「（单独的人物，不是游戏截图）」. "dialogue box, name tag" (and "UI" for Stable Diffusion) are excluded for every character. |
| README-L3 (nit) | 「对话框旁的头像，手机上在对话框上方」. |
| README-DEV (nit) | Both CSS files are named. Blinks, Rewop's scan and REC, and Latot's flicker are in `src/styles/portraits.css`; 小伏's sparks and the title's bolts and breathing are in `src/style.css`. The four cases that stop `node build.js` are listed (two files for one slot, bytes that do not match the extension, an unreadable file, a prompt that is not UTF-8), as are the title's shadow and breathing. |
| STORY-ROBOT-LINES (nit) | Both optional parts are done. A bullet under the Δ entry names gate-1 「秃是我自己选的。三角形才是天生的。」: keep the bald joke in words that fit a robot. The 改法示范 pair now ends 小伏「你一晚上没动了。」Δ「省电。」 instead of 「你手在抖。」「冷。」. Neither new line is in the story, and `tests/prompt.test.js` passes. |

### Reference files

- **SVG headers.** All six headers carry the new wording (REF-COMPOSITION). Otherwise the five portrait SVGs are unchanged. A fresh export renders their PNGs pixel for pixel the same as the committed ones, so those PNGs are not touched.
- **The title reference.** `title.svg` and `title.png` are now the figure alone, to match the art pack's 「导出参考图」 at cb7d961 (N3). They lose the glow, the circuit triangle, the motes, the bolts and their unused defs.
  - Two comments say that the game draws the triangle and the bolts. They also say that the bottom fade is the old way of drawing it, which the new art may copy or skip.
  - Made with a patched copy of `export-ref.js` (`review-round/export-ref.js`).
  - `title.png` was re-saved losslessly: 500,652 → 266,950 bytes, same pixels.
  - Viewed by eye: the new `title.png` is Δ alone, fading out at the bottom, with no backdrop.

### Where this round differs from the review's proposal

- **README-WATERMARK: no advice to erase the mark.** The review proposed erasing it with an editing app's 「消除」 tool.
  - Why: as I read China's rules on labelling AI-generated content (in force since 1 September 2025), they forbid deleting or hiding these labels, and helping others to do so. The 「AI生成」 labels of 豆包, 即梦 and 通义万相 come from those rules.
  - What the README offers instead: the app's own no-watermark download, the cut-out the game needs anyway, or tools that add no mark. It also asks the player to say the art is AI-made if they share the game.
- **PROMPT-BG: no hex code in the English prompts.** Midjourney and Stable Diffusion may letter "#0b1020" onto the picture, so the English says "plain flat dark navy background". The Chinese prompts keep the hex.
- **SAFETY-XIAOFU: no "(chest up)".** "head-and-shoulders portrait" frames her already, and it keeps the word "chest" out of her prompt.
- **REWOP-ZH: no 「（全知电网总管）」 in the image prompt.** A name in brackets is something an image model may letter onto the picture. The brief's heading carries it.
- **TITLE-POSE: knees-up, with the full figure mentioned.** The spec allows knees-up or a full figure, so 交付规格 still says a full figure is possible, but that the head gets small at 240 px. Every prompt and the self-check ask for knees-up. The fade line was replaced, as described in the table.
- **DELTA-HUMAN-WORDS: the weld seam and the shutter expression are in the brief, not the English prompt.** This keeps the English under 120 words. The Chinese prompt has the lowered shutter.

### Requests for the art-pack owner (`v11-art-pack`, cb7d961)

1. **The help text** (`src/artpack.js:614–615`). Its first sentence should become: 「想换一套立绘？点「导出改绘提示词」，照文件开头的用法，一次复制一段给会画图的 AI。「导出参考图」是旧造型，用 AI 写 SVG 时才用。」 The rest of the help can stay.
2. **The export note** (`:736`). It should become: 「已导出 PROMPT-portraits.md，在浏览器的下载文件夹里。照文件开头的用法用。」
3. **README.txt in the reference zip** (`:567`). It says 「背景最好透明；做不到就用一种纯的深色。」 That is wrong for Rewop, Latot and the title. It could add: 「rewop、latot 和 title 一定要透明：不透明的图会变成带条纹的方块或一块绿色，title 会盖住标题画面的背景。」
4. **Optional:** a header comment in `standaloneSvg`, like the one in `art/reference/*.svg` (old look, for reference only, composition per the prompt). The alternative is to zip `art/reference/*.svg` as they are. The README.txt already names the effect layers, so this matters less than items 1 to 3.

### Checks in this round

- **Prompt lint** (`lint-prompt.py`). It checks the following and found no problems:
  - every image has the four blocks;
  - each Chinese prompt starts with 「画一张图：」, ends with 「边框。」, has the plain-navy sentence and no 透明;
  - the English prompts have no negation words (no, not, without, avoid, never and the like), and none of: bust, youthful, unzip, visual novel, transparent, work order, the hex code;
  - Δ's and the title's English have no human words (bald, temple, deadpan, star, hair, skin, face, mouth);
  - each image's exclusion lines carry its own extras;
  - the other fixes above are present.
- **Prompt lengths** (`count-prompts.js`): the numbers are in "What I made".
- **Reference files:**
  - `same-pixels.py`: the installed files are exactly what the export makes.
  - `check-svg.py`: all six pass.
  - `compare.js` and `compare2.js` (A, B2, C2, D as in the first round): A 0 for all six, B2 0, C2 at most 1. D: delta 207, xiaofu 230, title 190; rewop, latot and order 0.
- **The art-pack branch at cb7d961.** I used a read-only `git archive` into `review-round/integ/`, with this branch's `art/` copied in.
  - Build: `node build.js` gave no notes and no art slots, and built 744.8 KiB.
  - Prompt export (`integ-check.js`): `SPICE.ART_PROMPT` equals `art/PROMPT-portraits.md`, and 「导出改绘提示词」 downloads it byte for byte. The help text is still the old one (request 1).
  - Reference export (`integ-ref.js`): the art pack's own export, `standaloneSvg(slot, { animate: false })`, renders the same as `art/reference/*.png`. The maximum difference is 1 for delta and xiaofu and 0 for the rest. Its title has no backdrop.
  - Phone walk-through at 390×844 (`integ-phone.js`):
    - 「导出改绘提示词」 → 「没有开始下载？显示文本」 shows the same text as the file;
    - importing `IMG_1234.png` gives 「请先给图片选一个位置。」;
    - choosing 小伏 under 用在, then 「使用这张图片」, applies it;
    - the 小伏 row then has 「镜像」 and 「恢复内置」, while untouched rows have no 镜像;
    - the first press of 「恢复全部内置」 shows 「再点一次：丢掉导入的图片」, and the second brings back the built-in picture;
    - no page errors.
  - Strings and limits: every 设置 → 立绘 string the README quotes is in cb7d961's `src/artpack.js`, and so are the 768/1024 px resize limits, the 200 KB SVG limit and the four SVG refusals. 「剧情回顾」 is in `src/ui.js`. The cases that stop the build match its `build.js`.
- **This branch:** `node build.js` built `dist/SPICE-MVP.html` (643.9 KiB). `node --test tests/`: 207 tests, 207 pass, 0 fail.

### Not checked

No image model or chat AI was run on the new prompts here. The tool behaviour they rely on comes from the review and from what the tools are known to do; I did not test it. Examples: Midjourney's `--no`, Stable Diffusion's negative field, the SDXL sizes, and which apps add visible marks. The first image the player makes is the real test, so the README tells them to draw Δ first.
