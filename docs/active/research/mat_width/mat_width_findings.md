Status: draft (brief 1070 W0, measured 2026-12-03; waits for the owner's pick)

# The wider mat: the options measured (brief 1070 W0, T-842)

*Builder, branch `feat/mat-width-page`. No game code changed: the widths were rendered through the
dev build's Mat Tuner storage key (`tabletop_guild_mat_tuning`: `matSteps`, and `matAspect` = 6.5 /
steps so the height stays 1040 u) written into a fresh headless Chrome profile before the game
loaded, and for option C an in-memory Vite transform holding the art at today's 2×
(`globalThis.__pickArtSteps`), both confined to `capture.mjs` here. Every number below is measured
in the running game (headless Chrome, a new guild made by real clicks on the Starter Camp) unless
marked reasoned.*

The pick page: `mat_width_options.png` (strip 1 at 1920 × 1017, strip 2 at 1920 × 1080, each shot
at 100 %). Raw numbers: `measures.json`; shots: `shots/`. Re-run: `node capture.mjs`,
`node capture.mjs --options=15 --keep-art`, `node compose.mjs`.

## In short

- At the owner's maximised window (1920 × 1017) the mat's column is **1780 × 889 px**. The height
  binds: the mat fits at **0.85**, so today's 12-step mat is 1632 px wide and leaves **74 px of wood
  each side**; that gap is what the hovered orb crosses (**110 px slide**).
- **The width that fills the column there is 13 steps** (a fractional 13.09 steps, 2094 u, is the
  exact edge, since the fit is floored to whole percent; 13 steps leaves 6 px a side, so a fractional
  step buys 6 px and is not worth it). At 13 the fit stays 0.85: **Tokens are exactly today's size
  and spacing at the owner's window, the mat is 136 px wider on screen, the orb slides 42 px.**
- 14 and 15 steps are wider than the column, so the width binds instead: the whole mat shrinks
  (fit 0.79 and 0.74), Tokens stand closer on screen, and wood opens above and below the mat.
- At 15 steps today's art rule (`round(2 × fit)`) **halves every Token to 64 px** at both owner
  windows. Keeping today's 128 px there (the owner's ruling) needs that rule changed.
- **Found on the way:** once the mat reaches the window's right edge (13 steps at both owner windows),
  the banners corner's "!" button sits **on the mat's top-right corner**. Today it sits on wood.

**Recommendation: A, 13 steps.** See the end.

## The options, measured

Spacing is two 1×1 Tokens edge to edge (128 u apart) on screen, 128 u × fit. Overlap is the drawn
art minus that spacing (Tokens already overlap today: art 128 px is wider than the spacing at any
fit under 1). Slide: the Atlas orb, tucked to popped, measured by a real hover.

### At 1920 × 1017 (the owner's window, maximised)

| | mat | mat on screen | fit | Token art | spacing | overlap | orb slide | wood a side / above and below |
|---|---|---|---|---|---|---|---|---|
| today 12 | 1920 × 1040 u | 1632 × 884 | 0.85 | 128 px | 109 px | 19 px | 110 px | 74 / 2 |
| **A 13** | 2080 × 1040 u | 1768 × 884 | 0.85 | 128 px | 109 px | 19 px | 42 px | 6 / 2 |
| B 14 | 2240 × 1040 u | 1770 × 822 | 0.79 | 128 px | 101 px | 27 px | 41 px | 5 / 33 |
| C 15 | 2400 × 1040 u | 1776 × 770 | 0.74 | **64 px** by today's rule; 128 px kept on the page | 95 px | 33 px (kept) | 38 px | 2 / 59 |

### At 1920 × 1080 (full screen)

| | mat on screen | fit | Token art | spacing | overlap | orb slide | wood a side / above and below |
|---|---|---|---|---|---|---|---|
| today 12 | 1747 × 946 | 0.91 | 128 px | 116 px | 12 px | 53 px | 17 / 3 |
| **A 13** | 1768 × 884 | 0.85 | 128 px | 109 px | 19 px | 42 px | 6 / 34 |
| B 14 | 1770 × 822 | 0.79 | 128 px | 101 px | 27 px | 41 px | 5 / 65 |
| C 15 | 1776 × 770 | 0.74 | 64 px by rule; 128 kept | 95 px | 33 px (kept) | 38 px | 2 / 91 |

At 1080 the column fits 12.2 steps at fit 0.91 (1956 u); any wider mat lowers the fit there, so every
option costs full-screen play some size. With A the full-screen mat becomes the maximised mat
(same 0.85, same Token spacing).

### At 1600 × 1000 and 2560 × 1440 (fit and art by today's rule)

| | 1600 × 1000: fit, art, spacing | 2560 × 1440: fit, art, spacing |
|---|---|---|
| today 12 | 0.76, 128 px, 97 px | 1.26, 192 px, 161 px |
| A 13 | 0.70, **64 px**, 90 px | 1.16, 128 px, 148 px |
| B 14 | 0.65, **64 px (63.98, the 1/64-short box of design_pixel_perfect §1)**, 83 px | 1.08, 128 px, 138 px |
| C 15 | 0.60, **64 px**, 77 px (kept at 128: overlap 51 px) | 1.00, 128 px, 128 px |

**Whole sizes:** every measured art size is a whole 64 px or 128 px (192 at 2560) except B at
1600 × 1000 (63.98 px, the known short box, which X2/X3 fix). The art steps between 1× and 2× at
`round(2 × fit)` = fit 0.75: A and B keep 2× at both owner windows; C drops to 1× at both; at
1600 × 1000 every wider option drops to 1× where today's mat keeps 2×. "Keep today's art size" at
those windows means changing `boardArtSteps` (`TokenSprite.jsx:75-78`) to hold 2×, which deepens the
overlap there.

## What would have to change to build it

Measured where it says so; the rest read from the code (reasoned).

1. **The game values.** `src/config/matGeometry.js`: `MAT_STEPS` 13 (or 14, 15) and `MAT_ASPECT`
   6.5 / steps (1/2 at 13; 13/28; 13/30), so the height stays 1040 u. `src/config/matTuning.js`: its
   repeated `ASPECT`, the `matSteps` row's `def`, the hint text's "1920 u", the walk-speed hints, and
   **`RETIRED_DEFAULTS`: add `matSteps: 12` and the old aspect** (`13 / 24`), or every dev device
   that ever opened the Mat Tuner keeps the old 12-step mat (the panel stores untouched rows).
   `ShippedBuild.test.js` holds the two in step.
2. **The world's places.** `systems/atlas/layoutInputs.js` `shippedMat()` follows `MAT_STEPS` on its
   own, so every place laid out from now on is laid on the wider mat: `Layout.js` puts camps in the
   outer band and rare species at the mat's edge, so **every frontier place's layout changes**
   (frontier places are laid out on click, never stored; settled places keep their stored boards).
   `world/cellMat.js` decides what stands on a place (heroes' worth of work, not area): unchanged.
   `world/placeGround.js` rolls its ground on `shippedMat()`: changes with it. The tests that pin
   layouts and ground (`AtlasLayout`, `AtlasSettle`, `AtlasStone`, `ShareGround`, `GroundPlacement`,
   `RiverCourse`, `RiversAsWater`, `HallNodesCamps`, the fixtures `groundV1.json`,
   `riversBefore370.json`) need re-reading and regenerating: 47 test files name 1920, `shippedMat` or
   `MAT_STEPS`, not all about the mat.
3. **The Starter Camp.** `data/starterCamp.json` was saved on 1920 × 1040; `StarterCamp.placementsOf`
   moves the whole camp so the two middles meet (+80 u at 13), measured on the page: the camp stands
   centred with new room both sides. No data change needed; the owner may re-lay it in the game and
   re-save it to use the room (an optional owner to-do, CMS sync). Its pond and Stone patch are rolled
   on the live mat at a new game (`Atlas.js:231`).
4. **Fixed Tokens** (`systems/board/FixedTokens.js`): no coordinates of their own; nothing to change.
5. **Hero bar, top bar, Controls, nav orbs.** The top bar takes the mat's on-screen width
   (`MatTopBar.jsx`, `useMatSize` × fit), the Controls button lines up with the mat's left edge
   (`MatControls.controlsShiftPx`, measured: 220 px today at 1017, 158 px at every wider option, its
   resting place), the orbs measure their reach against the mat's edges (`Bubble.orbReachPx`,
   measured above). The hero dock sits centred under the mat. None needs a change.
6. **The banners corner** (the "!" at the top right): at 13 steps it overlaps the mat's top-right
   corner at both owner windows (measured on the shots: the mat runs to x 1914, its top at y 67 at
   1017 and y 98 at 1080); at 14 and 15 it sits on the wood just above the mat. **A design question**
   (see the questions): keep a strip on the right of the column for it, or move it into the top bar.
7. **Saves with Tokens placed on a 1,920 u mat** (reasoned from `MatResize.js`, `SaveManager.js:475`,
   `Atlas.js:500`, `TerrainMap.cellIndex`): growing the mat moves nothing, so a loaded guild's Tokens,
   flags and heroes stay where they were, **in the left 1920 u, with the Hall 80 u (13), 160 u (14) or
   240 u (15) left of the middle and an empty strip on the right**. The stored ground grid is 60 cells
   wide; the new strip reads past its end, which `cellIndex` clamps to the last column, so **the strip
   repeats the right edge's ground** (a coast's sea or a Stone patch smeared across it). Every settled
   place's stored board is the same on travel. To make old guilds look centred a save migration would
   shift every point (Tokens, flags, heroes, floor loot, enemies, travellers' spots) by half the growth
   and pad each stored ground grid by half the growth each side (with the edge's or the main biome's
   ground), in the save version step. **A design question**: migrate, or leave old guilds
   left-aligned.
8. **The Token cap** (`MatCap.BASE_TOKEN_CAP` 128) is not tied to the mat. Today's mat holds about
   130 Tokens packed edge to edge (`bench/scenarios/referenceMat.mjs`), so room and cap meet; a
   13-step mat holds about 141, 14 about 152, 15 about 163 (reasoned, by area). The cap then binds
   before the room does; nothing breaks, the player simply has more open ground at the cap.
9. **The Atlas place picture and the map preview** (`atlas/WorldDrawer.jsx:150`,
   `atlas/mapPreview.js` `previewFit`): drawn from `matW()` live, so they follow; the picture becomes
   wider for its height (2.0 : 1 at 13 against 1.85 : 1 today) and, for the same drawer width,
   shorter, or one preview step coarser. Its tests (`AtlasMapPreview`) pin today's sizes. Not
   measured.
10. **The bench.** Every engine-bench scenario pins its own mat (`referenceMat.mjs` `pinMat`: S1 on
    11 steps, the S2 family, S5, S6, the S8 hour and the cap boards on 16 or 20, S3 on 20, S4 20 then
    6, S7 on 8, FS on 12 at 1040/1920), so the **work check is expected to read same work**
    (reasoned: not run, the bench is the director's). The drawing and crisp benches' new-guild cases
    (`movingCases.newGuild`) would stand on the wider mat: their figures move, but they are not the
    work check. `bench/micro/atlasWorld.bench.js` lays places on the new mat: timing only.

## Where it could change balancing

The owner: "This shouldn't really change balancing at all." Mostly right; where it could:

- **Walks on generated places.** Camps stand in the outer band and rare species at the mat's edge
  (`Layout.js`), so on a wider mat they can stand further from the Hall: a crossing at walk speed
  120 u/s is 16 s today, 17.3 s (13), 18.7 s (14), 20 s (15), and walking costs work time. Worst
  case a little less work an hour on far trips. The Starter Camp is unchanged (recentred, same
  spacing).
- **More room, same cap.** With the cap at 128 the player cannot hold more Tokens; they get more
  open ground, which matters only for spawners that place by area: events (`EventClock.js:186`) and
  random spawns (`EffectActions.js:192`) pick from the whole mat, so they land further apart on
  average. Spawners that plant within their reach (a Forest) keep their own local room.
- **Tell the balancer**: the walk figures above, and that frontier layouts all re-roll.

## Questions for the owner (for the director to batch)

1. **The width**: (a) **A, 13 steps (recommended)**; (b) B, 14 steps; (c) C, 15 steps (needs the
   art rule held at 2×).
2. **The "!" banners corner** where the mat reaches the window edge: (a) **move it into the top bar's
   right end (recommended)**; (b) keep a strip on the right of the mat's column for it (the mat then
   fills a little less); (c) leave it over the mat's corner.
3. **Guilds saved before the change**: (a) **shift them to the middle once on load, ground padded
   (recommended)**; (b) leave them as they are, the new room all on the right.

## Recommendation

**A, 13 steps.** It is the width that fills the column at the owner's maximised window (6 px of wood
a side instead of 74), so the orb slides 42 px instead of 110 and the Controls need no shift, and it
does so **without shrinking anything there**: the fit stays 0.85, Tokens stay 128 px on today's
spacing, and today's art rule keeps them whole at both owner windows. It adds 8 % room. Its costs:
full screen at 1920 × 1080 loses its small advantage (fit 0.91 to 0.85, the same as maximised), and
at small windows (1600 × 1000) Tokens step down to 1× a fit sooner, as they would at 12 steps on a
slightly smaller window. B and C shrink the whole mat at the owner's window (0.79, 0.74), add 8 and
14 px of overlap between neighbours, open wood above and below instead of beside, and C breaks the
art rule at the owner's own window.

## Measured and reasoned

- **Measured** (headless Chrome 158, dev build, new guild by real clicks, 100 %): every fit, mat
  size, column size, Token art size, orb slide, Controls position, the banners corner overlap.
- **Reasoned**: old saves on the wider mat (not loaded), the room per mat (by area), the bench's
  work (not run), the map preview's proportions, the walk times, the test list.
- **Not verified**: the built desktop app's window (WebView2) at 1017; the "!" overlap is from the
  shots, not a hit test.
