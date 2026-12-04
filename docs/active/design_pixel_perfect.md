Status: draft (brief 1080 X1 measured 2026-12-03; fixes built 2026-12-03, section 6)

# Pixel-perfect drawing and movement: measurements and plan

*Brief 1080 X1 (T-850, T-851), engineer, 2026-12-03, branch `feat/pixel-perfect`. No game drawing code
changed. Measured in headless Chrome 158 with the GPU on, perf build, by real clicks and real mouse
input; the main cases repeated in headless Edge 158.0.4370.45, the engine of this PC's WebView2
runtime (same version). Not measured inside the built desktop app.*

## In short

- **The owner's screens are at 100 %** (all three monitors read 96 dpi, measured from Windows).
  There, every Token, hero and carried ghost is already drawn **pixel for texel at a whole size**:
  2 device px a texel on the shipped mat at 1920 × 1080 (fit 0.91). The fractional positions the
  director asked about are real (the mat's corner at x 156.5, Tokens at x .19, .80 …) but **do not
  soften anything** at 100 %: Chrome draws each picture on whole device pixels at any sub-pixel
  phase (48 of 48 hero spots, 102 of 102 walking frames, 32 of 32 drag frames, every pan frame exact).
- **At 100 % three things do resample**, measured: the Hall's **drifting star sky** (every shot),
  the **glides** of the star map and the Encyclopedia chart onto a picked star or box (pictures
  resampled mid-glide), and, not a texel fault but a visible jitter, the **carried Token's ghost
  jumping about 5 px** between two landing spots as the pointer moves one pixel (19 of 31 moves).
- **At some other fits a Token's box comes out 1/64 px short** and, on a half pixel, drops a texel
  column: the crisp bench's own `ART 7` at 1600 × 1000 (measured, cause traced; none at the owner's
  fit). Its `CHANGED` verdicts there are the mat's ambient life passing by (measured: 0 with it off).
- **At 125 % nothing is whole**: every size is chosen in CSS pixels, so 2 CSS px a texel is
  2.5 device px and 1 is 1.25. Every picture on every screen is drawn with uneven texels, moving or
  not (rest 23 of 25, spots 48 of 48, walk 91 of 91, drag 32 of 32, star map 306 of 306 and
  Atlas 1,308 of 1,376 picture-frames).
- **Not reproduced at 100 %**: a hero distorted on certain spots or while walking, moiré while
  dragging the Atlas or the Encyclopedia. See "Questions for the owner".
- **Art size (X2)**: today's 2× Tokens are 128 px on a spacing of 116.5 px at the owner's window,
  so Tokens standing edge to edge overlap by about 12 px, against ruling 1. The pick page shows the
  ways out: `docs/active/research/pixel_perfect/art_size_options.png`. **Recommended: B**, art 1×
  with the whole mat on screen (the rulings' own answer at this window); C keeps 2× by letting the
  mat run a little past the window.

## 1. What was measured

### The method

`bench/browser/pixelKit.mjs` swaps any picture (an `<img>` or a canvas) for a **coded picture** of
its own size: every texel's red and green say where it is in its 64 × 64 cell, its blue which
picture it is. A screenshot (device pixels, so 125 % is judged as the screen shows it) is read
along every row and column: each texel bounded by its two neighbours must be exactly the
picture's step (its drawn width in device px over its natural width), and a colour no texel has
is a blend (resampled). Verdicts: exact, uneven (a texel thin or thick), blended.
`bench/browser/movingCases.mjs` runs the cases on a **new guild made by real clicks** (the shipped
mat), as the owner plays: `npm run bench:crisp -- --moving-only --window=1920x1080`, and at 125 %
`--window=1536x864 --dpr=1.25` (a 1920 × 1080 screen at 125 % is 1536 × 864 CSS px).

### Where things stand at the owner's window (measured)

| window | what it is | mat fit | Token art on screen | device px a texel |
|---|---|---|---|---|
| 1920 × 1080, 100 % | the owner's screen, full screen | 0.91 | 128 px for 64-px art | 2 (whole) |
| 1920 × 1017, 100 % | the same screen, the app maximised | 0.85 | 128 px | 2 (whole) |
| 1536 × 864, 125 % | a 1920 × 1080 screen at 125 % | 0.70 | 64 CSS px = 80 device px | 1.25 (not whole) |

The mat's corner sits at **x 156.5** at 1920 × 1080 (measured: `getBoundingClientRect`): the
board's box is 1780 px, the fitted mat 1747 px (`round(1920 × 0.91)`, `useBoardScale.js:102`),
centred by flex (`Board.jsx:127`, `:131`), so (1780 − 1747) / 2 = 16.5 px. Token boxes then land
at fractional device px (fractions .19, .80, .05, .83, .50, .38 …), heroes and walkers too
(`translate()` in mat units, `MatHero.jsx:337`, `MatToken.jsx:300`). **Measured harmless at 100 %**:
Chrome paints each picture snapped to whole pixels (Tokens at rest) or samples it nearest-neighbour
at its phase (transformed heroes and enemies), and a whole-size picture comes out pixel for texel
either way.

### Census: every picture on each screen at rest (measured, 1920 × 1080, 100 %)

| screen | pictures | device px a texel | not whole |
|---|---|---|---|
| mat | 18 Tokens, the hero, the ground and life canvases | 2 and 4 | none |
| Guild Hall star map | 55 stars and star canvases | 1, 2, 3 | none |
| Atlas | 170 tiles, icons, Token pictures, the world canvas | 1, 2 | none |
| Encyclopedia chart | 6 icons | 1, 2 | none |

At 125 % every one of these is 1.25, 2.5 or 3.75 device px a texel (measured).

### The cases: today's figures (the "before")

Faults per case: picture-frames (or shots, or spots) not drawn pixel for texel. `bench:crisp`,
perf build, Chrome 158, 2026-12-03, run back to back on this PC.

| case | what | 1920 × 1080, 100 % | 1536 × 864, 125 % |
|---|---|---|---|
| `rest` | every picture on the mat at rest (uneven counts) | **0** of 25 | **23** of 25 |
| `spots` | the hero on 48 sub-pixel spots | **0** of 48 | **48** of 48 |
| `walk` | the hero walking (game running, its own glide), 4 s | **0** of 102 (101 had moved) | **91** of 91 |
| `drag` | a Token carried, one device px a step: the ghost | **0** of 32 | **32** of 32 |
| | the ghost jumping > 2 px on a 1-px move (said) | 19 of 31 | 18 of 31 |
| `sky` | the Hall's drifting stars, 8 shots | **8** of 8 (worst 94.6 % in the tile's colours) | **8** of 8 (87.1 %) |
| `pan-hall` | star map dragged one device px a step | **0** of 448 | **306** of 306 |
| `glide-hall` | the star map's glide onto a picked star (slowed to 3 s) | **22** of 346 | **177** of 177 |
| `pan-atlas` | the Atlas dragged one device px a step | **0** of 1,376 | **1,308** of 1,376 |
| `pan-codex` | the Encyclopedia chart dragged | **0** of 64 | **64** of 64 |
| `glide-codex` | the chart's glide onto a picked box (slowed to 3 s) | **51** of 121 | **129** of 129 |

Two blended canvases at rest (100 %) are the ground and the life canvas under a translucent dark
layer over the mat (said, not judged). An earlier run read `pan-hall` 1 of 448 at 100 %: one
picture-frame, not repeated. The stress board's own checks (S2 at 1920 × 1080, fit 0.58, art 1 device px a texel): every art
pixel even (105 of 105), 91 of 92 still Tokens exact at rest (`SOFT` 1), the cases changed 0–3
still Tokens each (`CHANGED: loot`, 1 Token softened), the walking hero 100 %, floor loot one shape.
At 125 % (S2 fit 0.44): 105 of 105 Tokens with uneven art rows.

## 2. The causes, ranked by how much softness each explains

1. **Sizes chosen in CSS pixels (all softness at 125 %; none at 100 %).** Measured: at 125 % every
   picture on every screen is uneven. The art step `boardArtSteps` rounds `2 × fit` in CSS px and
   never reads `devicePixelRatio` (`src/ui/components/base/TokenSprite.jsx:75-78`, `:81-84`), so at
   fit 0.70 a texel is 1 CSS px = 1.25 device px. The same for the drag ghost
   (`src/ui/dnd/DragGhost.jsx:91`, `:110`), the hero dock (`dockHeroView.js:56`), the Atlas
   (`ART_SCALE = 2`, `src/ui/components/atlas/worldMapLayout.js:17`), the Hall's sky
   (`SKY_SCALE = 2`, `HallSky.jsx:3`) and stars (`GuildHallBoard.jsx:112`, `--star-px`), and the
   Encyclopedia's icon sizes. Only the walkers' glide already counts device pixels
   (`MatHero.jsx:290`, `MatToken.jsx:290`, `HeroBubbleLayer.jsx:245`).
2. **The Hall's star sky drifts on a linear easing (the whole star map, all the time it is open).**
   `src/tailwind.css` `[data-hall-sky] { --gi-sky-ease: linear; }` with `.gi-sky-drift-stars`
   (`will-change: transform`, a 600 s slide of 1024 px): the layer stands at a fractional offset in
   almost every frame and the compositor resamples it. Measured: 8 of 8 shots, 5.4 % of the sky's
   pixels (the stars' edges) in colours the tile does not have; with `steps(1024, end)` (one screen
   pixel at a time, which the CSS comment already names) 100 % in every shot. Brief 210 D1 asked
   to "try linear motion; if it shimmers at pixel scale, show the owner both": it does.
3. **Glides on the compositor (every picture, for about 0.3 s after a pick).** The star map's
   centring glide (`GuildHallBoard.jsx:359`, `transform 300ms ease-out`) and the Encyclopedia's
   (`EncyclopediaChartView.jsx:70` `GLIDE`, `:449`) slide the whole view through fractional
   offsets as a transition, which Chrome runs on the compositor and resamples. Measured at 100 %:
   every picture of the chart blended mid-glide (5 of 5 at view x 1176.13, real speed); slowed
   tenfold so the shots land in it, 22 of 346 (star map) and 51 of 121 (chart) picture-frames.
   Screenshot: `research/pixel_perfect/glide_codex_100.png`.
4. **The carried Token's ghost jumps between two landing spots (Token drags; a jitter, not a
   texel fault).** `LandingGhost.jsx:41-46` stands the ghost on the landing `useTokenDragLanding`
   returns, moved by `ghostSnap.js:26-37`; near other Tokens the nudged landing flips sides as the
   pointer moves one pixel, so the ghost moves ± 2.6 px up and down (measured: snap translate y
   -2.49, +2.61, +2.61, -2.61 … on consecutive 1-px moves; 19 of 31 moves jump more than 2 px).
   The ghost is drawn pixel for texel in every frame. ⚠️ `HitboxRings.jsx`, `dragLanding.js`,
   `ghostSnap.js` and `LandingGhost.jsx` are being changed by another builder: **re-measure the
   `drag` case after that lands**.
5. **Fractional positions (refuted as a softness cause at 100 %).** The mat's corner at x 156.5
   and every sprite at a fractional device px are measured; the drawing is not soft for it
   (rest 0, spots 0 of 48, walk 0, drag 0, pans 0 at 100 %, in Chrome and in Edge). What a
   fraction does decide is which pixel a half rounds to, picture by picture: once sizes are whole
   at 125 % (cause 1), positions must be whole device px too, or a picture at x.5 and its outline,
   shadow or bubble can round apart.

6. **Sprite boxes 1/64 px short, at some fits (the bench's own window, not the owner's).** The
   director's 1 December figures (`bench:crisp` at its default 1600 × 1000: CHANGED land, flash,
   spawn, walk; SOFT 9; ART 7) re-run today: ART 7, SOFT 8, CHANGED flash, spawn, walk, turn, loot.
   - **ART 7** (measured, S2 at fit 0.53): every one of the 7 Tokens has its picture's two middle
     columns dropped, a box 63.984375 px wide (the art's 120.755 mat units at zoom 0.53 land a hair
     under 64 and Chrome's layout keeps 1/64 px) and its left edge at x.5 (1303.5, 371.5, 1219.5,
     795.5 …), so snapping draws it 63 px wide. Sized in mat units by `boardScaleAt`
     (`TokenSprite.jsx:81-84`), placed at `left` (`MatToken.jsx:310`). At the owner's fit 0.91 the
     size lands on 128 exactly and none drop (measured 0); it hangs on the fit's float rounding.
     This is the 2026-11-08 diagnosis's "bottom-row leftovers, cause not traced". X2 sizes the art so
     it never falls short (round up to the layout grid), X3 puts positions on whole device pixels.
   - **CHANGED is the mat's own life, not the cases** (measured): with the six ambient switches off
     (`--off=ambientWater,…,ambientClouds`) every case changed 0 still Tokens, against 0–1 with
     them on; the threshold (5 %) only fails a case through the one Token a passing bird or cloud
     shadow softens. The `--off` option is now there for that.
   - **SOFT 8** stays with ambient off (measured): not traced further; the same 1/64-px boxes are
     the likely cause (reasoned).

**Not reproduced** (measured, 100 %, Chrome and Edge headless): a hero looking wrong on certain
spots (48 sub-pixel phases, every one exact) or walking (102 frames, 101 of them moving, all exact);
moiré dragging the Atlas (1,376 picture-frames exact) or the Encyclopedia (64 exact). Headless
Chrome is not the app's window: WebView2 presents through Windows' compositor, which this bench
cannot see. If the owner still sees these after X2 to X4, the next step is to measure inside a test
build of the app (its own identifier, Chrome's debugging port opened through
`WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS`), as the 2026-11-08 diagnosis proposed.

## The art size at the owner's window (the pick for X2)

`research/pixel_perfect/art_size_options.png`: the real game (perf build), a new guild, 1920 × 1080
at 100 %, each option at 100 % with no scaling. Rendered by a throwaway Vite plugin in the capture
script (`globalThis.__pickArtSteps` / `__pickFit` patched into `TokenSprite.jsx` and
`useBoardScale.js` as the build loads them, never on disk) and the perf build's Mat Tuner key in the
headless profile's own storage: nothing a player can reach, nothing in the worktree.

| | art | mat | spacing on screen | for the player | measured / reasoned |
|---|---|---|---|---|---|
| today | 2× (128 px a Token) | 12 steps at fit 0.91 | 116.5 px | Tokens edge to edge overlap by about 12 px: against ruling 1 | measured |
| **A** | 2× | **10 steps** fit, at 1.09 | 139.5 px | nothing overlaps; about 30 % less mat (about 90 Tokens at the spacing, under the 128 cap: reasoned from the shipped mat's ~130); the camp squeezed; brief 1070 W0's wider mat is off. A game change (`MAT_STEPS`), not drawing only | fit and sizes measured; the count reasoned |
| **B** | **1×** (64 px) | 12 steps at 0.91, as today (13 to 15 still 1×) | 116.5 px | nothing overlaps; every Token and hero on the mat half today's size, ground between them. Drawing only. The screenshot's ground is finer too (it follows the art step today); X2 can keep it as it is | measured |
| **C** | 2× | the 12-step mat at fit 1, larger than its space | 128 px | nothing overlaps; about 11.1 × 5.95 of 12 × 6.5 steps show, half a step hidden under the bars on each side; a new drag on the mat to reach the rest; a wider mat hides more. Changes ruling 1's "the mat's spacing fits the window" | measured |

**Recommendation: B.** It is the only option that keeps every standing ruling (art a whole size,
Tokens never larger than their spacing, the mat's spacing fitting the window), works unchanged at
brief 1070 W0's wider mat and at 125 % (`floor(2 × fit × dpr)` device px), keeps the Token cap and
the engine's work as they are, and is drawing only. Its cost is plain on the page: everything on
the mat is half today's size at 1920 × 1080. If that is too small, C keeps 2× at the price of a
new control and the ruling; A is not recommended (fewer places, under the cap, against W0).

### Screenshots (`research/pixel_perfect/`, enlarged nearest-neighbour)

- `rest_mat_100_vs_125.png`: the Guild Hall Token and the hero at 100 % (2 device px a texel,
  even) and at 125 % (1.25: rows of 1 and 2).
- `atlas_100_vs_125.png`: the Atlas at 100 % (2) and 125 % (2.5).
- `sky_linear_vs_steps_100.png`: the Hall's stars under today's linear drift (edges blended) and
  under `steps(1024)` (every star pixel its own colour).
- `glide_codex_100.png`: the Encyclopedia chart at rest and mid-glide at x 741.20 (resampled).
- `art_size_options.png`: the pick page.

## 3. The fixes, by phase

Every phase is drawing only: no file the engine runs reads the art size (`boardScaleAt`,
`boardArtSteps` and `tokenSizeFor` are read only under `src/ui/`; checked by grep of
`src/systems`, `src/config`, `src/utils`). Game positions stay exact; only what is drawn rounds.

### X2 (T-850): art at whole device-pixel sizes on the mat, by the owner's pick

- **The rule in device pixels**: `boardArtSteps(fit, dpr)` gives device px a texel, chosen by the
  picked option (option B: `max(1, floor(2 × fit × dpr))`, never larger than the spacing; today's
  `round(2 × fit)` in CSS px breaks both rulings); `boardScaleAt(fit, dpr)` = steps / (fit × dpr)
  mat units, **nudged up so the zoomed size never lands under the whole size** (cause 6: today it
  can come out 1/64 px short and a box at x.5 drops a texel column). `src/ui/components/base/TokenSprite.jsx:56-84`.
- **The device pixel ratio as live state** beside the fit: `MatFitContext.jsx` (`useMatFit`,
  `setLiveMatFit`), with a `matchMedia('(resolution: …dppx)')` listener for a window moved to
  another screen or a scale change.
- **Callers that turn the step into CSS px**: `DragGhost.jsx:91`, `:110`; `dockHeroView.js:56`;
  `HeroInspectionSheet.jsx:121`; `DragMarks.jsx:20`; `matMarks.js:22`, `:62-87`;
  `lootFlight.js:12`; the rest of `boardScaleAt`'s 25 callers pass it through.
- **The ground follows the art step** (`TerrainCanvas.jsx:121`, `groundScreen.js:17-19`): with
  option B its pixel halves (4 → 2 device px) and the canvas holds four times the pixels
  (437 × 237 today): a finer ground and a longer build per Region (`bench:micro`'s `groundScreen`).
- Option A changes the mat's step count (`matGeometry.js:44` `MAT_STEPS`): **not drawing only**
  (the work check moves; brief 1070 W0 and the Token cap are affected). Option C makes the mat
  larger than the window and pannable (`Board.jsx`, `useBoardScale.js`, a new pan on the mat).
- Tests that pin today's rule: `MatFit`, `LootBob`, `GroundScreen`, `GroundOnMat`, `MatZoom`,
  `FightBars`, `DragMarks`, `BubbleLayout`, `HeroPanelH2`, `CombatScreen`.
- **Reads after X2**: engine work check **same work** (B or C; A changes work). `bench:draw
  --compare`: frame work the same or lower (smaller sprites); the ground's build longer under B.
  `bench:crisp`: `rest` 0 at both scales; at 125 % `spots`, `walk`, `drag` fall to 0 once X3
  rounds positions.

### X3 (T-851): one device-pixel rounding helper for every placed and moving sprite

- `src/ui/utils/devicePixel.js` (new): `snapCss(px, dpr)` and `snapMat(u, { fit, dpr, origin })`,
  mat units in, mat units out that land on a whole device pixel from the mat's own corner.
- **The mat's corner on a whole device pixel**: `Board.jsx:125-149` (the flex centring of the
  1747-px box in 1780 px puts it at .5; centre by an explicit, rounded offset).
- **Writers**: `MatToken.jsx:272-319` (left/top, the walker's `translate`), `useWalkerFollow`
  (`MatToken.jsx:49-101`), `MatHero.jsx:279-343` and `useHeroFollow`, `walkerGlide.js:15-19`
  (jumps of whole device px between snapped ends; a diagonal's shorter axis), `HeroBubbleLayer.jsx`
  (~245-279), `FlagLayer.jsx`, `SpriteLayerView.jsx` with `lootArc.js` (the bob already steps in
  whole art px: `lootBob.js:38`), the drag ghost (`pickupFlight.js:41`, `ghostSnap.js:9-13`), and
  `LandingGhost.jsx` once the other builder's change has landed.
- ⚠️ With option B (1 device px a texel) X3 is not optional: a picture whose box lands on a half
  pixel can drop a column (cause 6, measured at 1 device px a texel); whole-pixel positions end it.
- **Reads after X3**: engine work check **same work**. Drag bench: yes (the ghost's writes).
  `bench:crisp`: `spots`, `walk`, `drag` 0 at both scales; the `drag` jump count re-read.

### X4 (T-851, builder): the pannable views in whole device pixels

- **Pans**: the star map (`GuildHallBoard.jsx:72-92` `clampPan` rounds in CSS px,
  `:283-296` the drag, `:349-359` the board and its .5 centring), the Atlas (`WorldMap.jsx:433-478`,
  `translate3d`), the Encyclopedia (`EncyclopediaChartView.jsx:404-449`), `panDrag.js` (pointer
  and wheel deltas are fractional at 125 %): round the drawn offset at write time, keep the view.
- **Glides**: `GuildHallBoard.jsx:359` and `EncyclopediaChartView.jsx:70`: held poses in whole
  device px (`fx/pixelSteps.js` `heldPoses`, as `pickupFlight.js` already does) instead of a CSS
  transform transition.
- **The sky**: `tailwind.css` `--gi-sky-ease` to `steps(1024 × dpr, end)` (one device pixel at a
  time; the stars step about every 0.6 s), `HallSky.jsx`. The linear drift was the owner's look
  (brief 210 D1: "try linear; if it shimmers at pixel scale, show the owner both"): it measurably
  shimmers, so the eye-check shows both (`sky_linear_vs_steps_100.png` is the still version).
- **Art inside the views at whole device px**: `worldMapLayout.js:17` `ART_SCALE`, `HallSky.jsx:2-4`,
  `GuildHallBoard.jsx:112` `STAR_SCALE`, the Encyclopedia's icon sizes, the Atlas's Token pictures
  (`WorldMap.jsx:326`).
- **Reads after X4**: engine work check **same work**. `bench:draw --compare --only=S2,hall,atlas`
  (the sky stepping is a compositor transform either way). `bench:crisp`: `sky`, `pan-*`,
  `glide-*` 0 at both scales.

### X5 (T-852, builder): the guard

`bench:crisp` runs at `--dpr=1` (1920 × 1080) and `--dpr=1.25` (1536 × 864) in the bench routine,
beside the drag bench; every moving case must read 0. The stress board's still-Token and floor-loot
checks still read CSS pixels and run at dpr 1 only today: make them device-pixel aware.

## 4. The bench, as extended in X1

`bench/crisp.mjs` (with `bench/browser/movingCases.mjs`, `pixelKit.mjs`): `--dpr=`, `--moving-only`,
`--no-moving`, `--moving=<cases>`, `--off=<switches>`; the stale `gear` case (the gear pulse is
gone since brief 1060 H1) replaced by `float`, the hover float written as `lootBob` writes it.
The glide cases slow the glide tenfold with a page style (the same path and easing) so the shots
land inside it.

## 5. Questions for the owner (for the director to batch)

1. **The art size at your window (X2)**, from `research/pixel_perfect/art_size_options.png`:
   (a) **B: art 1×, the whole 12-step mat on screen (recommended)**; (b) C: art 2×, the mat a
   little bigger than the window, dragged to reach its edges; (c) A: art 2×, a 10-step mat.
2. **The hero that looks wrong on certain spots: what do you see?** (a) its outline (the white or
   green line round it) a pixel off on one side; (b) the hero itself squashed, or a row of its
   pixels doubled; (c) it shakes or flickers by a pixel while standing; (d) it was in the hero bar
   or a panel, not on the mat. (Measured: on the mat, at 100 %, never (b).)
3. **The Atlas and the Encyclopedia: when does it shimmer?** (a) while you drag them; (b) right
   after a click, as the view slides to what you picked; (c) as the Atlas opens or closes.
   (Measured: only (b) resamples today; (c) was not measured.)

## 6. As built: the fixes (2026-12-03, branch `feat/pixel-perfect-fixes`)

**The owner's squashed hero, reproduced** (headless Chrome 158, 1920 × 1017 and 1920 × 1080, 100 %):
a hero **with an animation sheet** (recruit, fighter, rogue, wizard, ranger) whose box's `translate`
lands on **exactly half a device pixel** is drawn with rows or columns of 1 and 3 device px instead
of 2 (`{1: 1746, 2: 11542, 3: 1746}` runs at y + 0.5; 0.49 and 0.51 exact; a still portrait exact
at the half). The sheet's frame is moved inside the box by a transform of its own
(`AnimatedHeroSprite.jsx:73`); with the box on a half every texel edge falls on a pixel centre.
X1 missed it: the new guild's first hero is a still portrait, and its phases (eighths, from a
random start) never hit the half. At fit 0.85 a box at whole mat units hits the half on one place
in 20 per axis (0.85 × 10 = 8.5), at 0.91 one in 100 (reasoned from the arithmetic). Picture:
`research/pixel_perfect/fix_hero_half_pixel_1017.png`. **Fix**: hero and walking-enemy boxes on
whole device pixels (`src/ui/utils/devicePixel.js` `snapToDevice`, `walkerPlace`), the across on
`transform` and the down on `translate`, each gliding its own whole pixels (`walkerGlide.js`
`walkerGlideAxes`; one glide for both axes passed the shorter axis through fractions, halves among
them); the mat's corner on a whole device pixel (`Board.jsx`, a `left`/`top` nudge).

**The Atlas and Encyclopedia shimmer while dragged: not reproduced headless.** Coded pictures at
1017 exact (1,344 and 64 picture-frames), and with the real looks (filters, text, lines, no coded
pictures) every drag step is the view at rest moved, to the pixel: 0 of 24 steps at 1920 × 1009,
1017, 1023 and 1040 (1 and 3 px steps). What is left is the app's own window: `bench/crispApp.mjs`
runs the same checks inside a desktop test build (steps at the top of the file).

**The sky**: `--gi-sky-ease: steps(1024 × dpr, end)` (`HallSky.jsx` `skyEase`), on; linear (the
look of brief 210 D1) is the before, shown in `fix_sky_linear_vs_steps_1017.png`.
**The glides**: held poses on whole device pixels on the same curves (`fx/pixelGlide.js`), the
Hall's board painted on the main thread (`will-change: contents`). Picture: `fix_glides_1017.png`.
**The device-pixel rule**: `boardDeviceSteps(fit, dpr)` = round(2 × fit × dpr) device px a texel
(at 100 % unchanged; at 125 %, fit 0.70: 2, so a Token is 128 device px where it was 80 drawn
uneven), `boardArtSteps` and `boardScaleAt` follow, and the hero bar's figures, the marks and the
plates; the mat is drawn again when the ratio changes (`useDevicePixelRatio`).

Faults / judged, `bench:crisp --moving-only`, perf build, before (the joined eye branch) and after,
run back to back on this PC (the bench's cases as changed today: `spots` through the engine with a
sheet hero, 256 places; `glide-codex` is the chart gliding back to its start after a drag away):

| case | 1017 before | 1017 after | 1080 before | 1080 after | 125 % before | 125 % after |
|---|---|---|---|---|---|---|
| rest | 0/24 | 0/24 | 0/25 | 0/25 | 23/25 | 8/24 |
| heroes (new) | | 0/1 | | 0/1 | | 0/1 |
| spots | **2**/256 | 0/256 | **3**/256 | 0/256 | 256/256 | 0/256 |
| walk | 0/50 | 0/96 | 0/49 | 0/99 | 85/85 | 0/96 |
| drag | 0/32 | 0/32 | 0/32 | 0/32 | 32/32 | 32/32 |
| sky | 8/8 | 0/8 | 8/8 | 0/8 | 8/8 | 8/8 |
| pan-hall | 0/384 | 0/384 | 0/448 | 0/448 | 306/306 | 306/306 |
| glide-hall | 15/219 | 15/438 | 15/231 | 0/462 | 149/149 | 222/222 |
| pan-atlas | 0/1344 | 0/1344 | 0/1328 | 0/1376 | 1229/1366 | 1173/1368 |
| pan-codex | 0/64 | 0/64 | 0/64 | 0/64 | 64/64 | 64/64 |
| glide-codex | 82/86 | 0/112 | 79/83 | 0/116 | 112/112 | 107/107 |

- `glide-hall` 15 at 1017 after: stars on the right half of the sky (x 1,100 to 1,540), partly
  blended (5 to 29 % of their pixels), where the Upgrade drawer slides in over the sky on a pick;
  one glide played (measured positions; that the drawer is what covers them is reasoned).
- **Left at 125 %** (for X4 and a follow-up): the views' own art scales are CSS px constants
  (`worldMapLayout.js` `ART_SCALE`, `HallSky.jsx` `SKY_SCALE`, `GuildHallBoard.jsx` star scales,
  the Encyclopedia's icon sizes) and their pans round in CSS px; the carried Token's ghost (32/32);
  `rest` 8 (a canvas at 3.999 device px a texel: the ground's step, `groundScreen.js`, not traced).

## Measured and reasoned

- **Measured**: the screens' scale; the fits and sizes at three windows; the census; every row of
  the table; the sky with linear and stepped easing; the chart's glide; the ghost's jumps; the
  same pans and walk in Edge 158; that no engine file reads the art size.
- **Reasoned**: why Chrome keeps whole-size pictures exact at a fractional phase (snapping at rest,
  nearest sampling under a transform); the WebView2 window possibly differing from headless; the
  ground's cost under option B; the X2–X5 file lists (read from the code, not built).
- **Not verified**: the built app; X2–X5's costs (bench in the owner's downtime once built).
