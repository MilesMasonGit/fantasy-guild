# Lane K: drawing and start-up hot paths (read-only survey, 2026-12-13)

Worktree `C:\Users\16048\Projects\fantasy_guild_v2\.claude\worktrees\cl2`, branch `cleanup/1213`.
Nothing was run (no bench, build, test or dev server). Every gain below is **reasoned, not
measured**; each finding names the measurement that would prove it. Rule numbers are
PERFORMANCE.md's (rules 1-21, lines 46-189).

## Ranking (expected gain x safety)

| # | Finding | Gain (reasoned) | Risk | Confidence | Scene exists? |
|---|---|---|---|---|---|
| K1 | Mat rebuilds its whole ground plan (45-76 ms long task) on every return from the Guild Hall or the Atlas | High: one 45-76 ms main-thread block per return, in the glide's last frame | Low | High | `hallglide` yes; `atlas` broken |
| K2 | Title screen: the main page's hidden mat builds a meadow ground and runs AmbientLife behind the opaque title | Medium-high: one ground plan + screen pass at boot, 8 writes/s while the title shows | Medium | Medium (reasoned, not verified in game) | No title scene: write one |
| K3 | Every pointer move on the mat runs the hero alpha test twice, spreads every Token into an array, and reads the mat's box | Medium on hover-heavy play | Low | High | Partial (stack-writes hovers); hover-sweep scene best |
| K4 | Atlas "you are here" glow is an infinite SVG SMIL animation outside the clocks; keeps running while minimised | Low (frames while Atlas open and window minimised/hidden) | Low | High (code), gain unverified | `atlas` broken; MinimisedQuiet-style test instead |
| K5 | WorldMap re-renders every hit area (each wrapped in a Tooltip) on every pan pointer move and every hover change | Medium while panning the Atlas | Low | Medium | `atlas` broken: fix first |
| K6 | HeroBannerLayer's no-deps layout effect reads layout after every render, even with no banners | Low | Low | High | `notify` scene, profile forced layouts |
| K7 | Limes mark watches every DOM mutation in the whole body while a lesson names a non-mat target | Low-medium during lessons only | Medium | Medium | No scene |
| K8 | WorldCamera's no-deps layout effect measures two boxes after every render on the world side | Low | Low | Medium | `atlas` broken |

Checked and found fine (no finding): fonts (seven self-hosted woff2 in `public/fonts`, ~91 KB
total, two preloaded, declared in `src/styles/main.css:9-95`; the @fontsource packages are not
imported by `src` or `cms/src`); `workBar.js` (writes only on change, on onStep); ScrollingName's
infinite animation (hover-only, cancelled on leave); ParticleOverlay (rAF only while particles
fly, sleeps otherwise, `ParticleOverlay.jsx:179-219`); Tooltip (pointer moves write no state,
`Tooltip.jsx:84-89`); module Maps keyed by instance or hero id (`lastTheft`, `eventArrival`,
`spawnMotion`, `rareTwinkle`, `fightFloats` lanes, `fightWatch`, `fightPanelStore`,
`stubLanding`, `DndKit` maps): each is cleared on reset/stop or self-expires (STALE_MS); the
caches (`masteryDial` capped at 1100, `taskRing` diskCache by radius, `levelUpFlash` by radius,
`panelBackdrop` by tone, `groundSheets`, `mapPreview`, WorldMap `artImages`/`standIns`) are
bounded by content, not by play time. ShopPanel strip hover does no layout read per move
(`ShopPanel.jsx:203-235`). World picture is painted in a worker (`worldPicture.worker.js`).

---

## K1. Ground plan rebuilt on every return to the mat from the Hall or the Atlas

**What.** `HallCamera.jsx:220` and `WorldCamera.jsx:245` render `{matSide && children}`: while the
Guild Hall (sky phase) or the Atlas (world phase) is shown, the whole mat unmounts. On return
MatBoard mounts afresh: `MatBoard.jsx:341-349` makes a new `groundSource` object
(`activeGroundSource`, `MatBoard.jsx:797-800`, a fresh `{seed, terrain, ground}`), so
`regionGround(groundSource, mat)` makes a new `ground`, and `TerrainCanvas.jsx:116`
`useMemo(() => timedBuild('plan', () => buildGroundPlan(ground)), [ready, ground, tuningRevision])`
rebuilds the plan **during render** (PERFORMANCE.md measures the plan at 45-76 ms per Region),
then `TerrainCanvas.jsx:130-141` runs the screen pass. The per-plan caches in
`groundScreen.js:147` (`looksByPlan` WeakMap) and `:364` (`propCells` WeakMap) are keyed by the
plan object, so they are lost too.

**Why it costs.** A 45-76 ms render on the frame the glide lands is a long task (rule: the
frame budget; PERFORMANCE "a frame that writes anything runs the full pipeline"). The plan
depends only on the Region's seed, terrain map, ground and the mat size and Tuner revision,
none of which change on a Hall or Atlas visit.

**Proposed change.** A one-entry (or two-entry) module cache in `TerrainCanvas.jsx` (or a small
`groundPlanCache.js`): key = `seed`, `terrain` reference, `ground` reference (the region's own
stored objects, stable across remounts), `mat.w`, `mat.h`, `tuningRevision`; value = the plan.
`buildGroundPlan` is pure (`terrain/TerrainSurface.js:74`), so returning the same plan object
gives the same bytes, and the WeakMap caches keyed by it come back for free. Clear the entry on
`GAME_RESET` and `BOARD_SWAPPED` to keep memory bounded (one plan).

**Why pixels and timing stay identical.** Same plan object, same screen pass, same
`putImageData`. The only timing change is that the return frame is shorter.

**Size.** ~25 lines. **Risk: low.** The key must include everything `regionGround` reads:
`src/systems/atlas/regionGround.js:137` takes `(region, mat, { biomes = worldTables()?.biomes })`,
so the `biomes` reference (CMS world tables, fixed at runtime) belongs in the key too; cache the
plan keyed on these, or cache at the `ground`-object level so `TerrainCanvas` sees the same
`ground` reference and its own `useMemo` does the rest. **Confidence: high** for the rebuild (code path read), medium for the 45-76 ms figure
applying on return (PERFORMANCE's per-Region figure).

**Measurement.** `npm run bench:draw -- --only=S2,hallglide --ab` (A = main, B = branch);
count `fg-perf:ground-plan` measures across the run (should drop to one); `bench:profile` on
`hallglide` for the longest task at the glide's end. The Atlas return needs the `atlas` scene
fixed first (see "Scenes to write").

---

## K2. Title screen draws a hidden meadow mat and its ambient life behind an opaque cover

**What.** `ReactRoot.jsx:302` always renders `<Board>`; before a slot is opened `activeRegion()`
is null, so `activeGroundSource` (`MatBoard.jsx:797-800`) returns `{seed 0, terrain null,
ground null}`, `regionGround` makes the default meadow, `TerrainCanvas` (`MatBoard.jsx:616`)
builds a plan and screen pass, and `AmbientLife` (`MatBoard.jsx:622`) runs on `onDue` at 8/s
(water shimmer, gusts, lava, sky sprites). Over it sits `LandingSceneLayer` (mounted from
`SlotSelectionModal.jsx:155`), `fixed inset-0` with an opaque `bg-[#0a0a0a]`, holding a
same-origin iframe (`landing.html` / `src/landing.jsx`) that boots a second whole game with its
own live mat (`landing.jsx:44` preloads all game art again; `src/systems/landing/LandingScene.js:525`
runs its own `setInterval`). The game loop proper starts only on slot open
(`EngineBootstrap.js:347-381`), so the main mat behind the title is static except AmbientLife.

**Why it costs.** Same-origin iframe shares the main thread (PERFORMANCE Chrome notes). Behind an
opaque cover the main page still spends one ground plan + screen pass at boot (45-76 ms class)
and 8 frame-writes/s of ambient canvases nobody can see (rule 1/2 "write only when pixels
change": these pixels are covered). On slot open `groundSource` changes, so the meadow plan is
thrown away anyway.

**Proposed change.** While no slot is open (no active Region), skip `TerrainCanvas` and
`AmbientLife` on the main mat (e.g. `ground` stays null when `activeRegion()` is null). Leave
the iframe alone.

**Why pixels stay identical.** The meadow is fully covered by an opaque layer the whole time the
title is up; the loaded Region's ground is built on slot open in both versions. **Must be
checked in the game**: whether the title fades out over the mat while the region is still null
(a frame of meadow could be visible during that fade). That one check decides it.

**Size.** ~5-10 lines. **Risk: medium** (the fade-out moment). **Confidence: medium (reasoned,
not verified in game).**

**Measurement.** No title scene exists: write a `title` scene (load the plain URL without
`?stress`, wait for the landing iframe's ready signal, sample 10 s) and read boot marks
`fg:boot:reactMounted`/`splashGone` plus `fg-perf:ground-plan` count; then `--ab`. Also a
screenshot pair at the title's fade-out frame.

---

## K3. Mat pointer moves: alpha test twice, Token array spread, mat box read

**What.**
- `MatBoard.jsx:370` calls `drawnTarget` (`pressRouting.js:25-32`), which calls
  `updateAlphaPointerEvents` (`alphaHitTest.js:260-323`): `document.querySelectorAll('[data-alpha-test]')`
  plus `getBoundingClientRect` per mat hero, then `document.elementFromPoint`.
- The same move then bubbles to the global `window` `pointermove` listener installed at module
  import (`alphaHitTest.js:328-343`, auto-run at the file's end), which runs
  `updateAlphaPointerEvents` **again** with the same coordinates. The first call may write
  `pointerEvents` on hero elements, which dirties style, so the second call's
  `getBoundingClientRect` forces a style recalc (rule 14: no layout reads per pointer move).
- `MatBoard.jsx:383` reads `el.getBoundingClientRect()` of the mat per move.
- `MatBoard.jsx:385` calls `flagClothOver` (`flagCloth.js:21-35`), which does
  `[...matEl.querySelectorAll('[data-token-art]')].find(...)`: a NodeList of every Token
  (130-300 on stress mats) spread into a new array per move, plus `getBoundingClientRect` per
  candidate flag (`flagCloth.js:5`).

**Why it costs.** Rule 14 (layout reads per pointer move) and allocation per move. On a busy mat
the clocks write every frame, so the first read in each move is a forced layout.

**Proposed changes (each pixel-identical).**
1. In `alphaHitTest.js`, remember the last `(clientX, clientY)` handled and the frame it was
   handled in (or simply the last event object); the window listener skips when the mat handler
   already ran for that exact event. Result identical: same inputs, same writes.
2. `flagCloth.js:23`: `matEl.querySelector('[data-token-art][data-token-id="' + CSS.escape(tokenId) + '"]')`:
   same first-in-document-order element as `.find`, no array.
3. Mat box: read once per move only when needed (it is already needed only when not on loot or
   hero); could reuse `pointerToMat` with a box cached on the `useLiveMatFit` change and resize
   (the mat does not move under a still layout). This one needs care (scroll/zoom): keep as
   optional.

**Risk: low** for 1 and 2, medium for 3. **Size:** ~15 lines. **Confidence: high** that the
double call happens (mat handler is a React handler on the mat; React's root listener runs before
the window bubble listener); gain reasoned.

**Measurement.** `npm run bench:profile` with a hover sweep and "forced layouts by caller";
`stack-writes` already does 60 real-mouse hovers (bench/README), usable as is for a before/after
count of style recalcs. Best: a `hoversweep` draw scene (mouse path across cap128 for 10 s) and
`--ab`.

---

## K4. Atlas "here" glow: infinite SVG SMIL animation outside the clocks

**What.** `WorldMap.jsx:386` (HereGlow, ~380-390):
`<animate attributeName="stroke" values={GOLD;GOLD_PALE} dur={GLOW_S s} calcMode="discrete" repeatCount="indefinite" />`.

**Why it costs.** Rules 1/2: no animation of its own outside `frameClock.js`; everything pauses
with `setDrawingPaused`. SMIL is not a CSS animation, so `body[data-paused]` does not pause it and
`MinimisedQuiet.test.js:44-118` (which parses only `tailwind.css` and `styles/*.css`) cannot see
it; `HiddenPageFx.test.js` checks only `.animate(`. It slipped past all three. Whether Chrome
schedules a frame per vsync for a discrete SMIL animation is unknown: if it does, the Atlas
draws every frame while open.

**Proposed change (pixel-identical).** Keep the SMIL, but call the SVG root's
`pauseAnimations()` / `unpauseAnimations()` from the drawing-pause subscription (`drawingPause.js`),
or drive the stroke on `onDue` every `GLOW_S*1000/2` ms (two colours, same phases). The first
is smaller and keeps the exact look.

**Risk: low. Size:** ~10 lines. **Confidence:** high on the breach, low on gain.
Also worth widening `MinimisedQuiet.test.js` to grep JSX for `repeatCount="indefinite"`.

**Measurement.** Needs the `atlas` scene fixed; `bench:profile` on the open Atlas with the
pointer still: count frames per second produced (a still Atlas should produce ~2 frames/s from
the glow, not 60).

---

## K5. WorldMap re-renders every hit area per pan move and hover

**What.** In `WorldMap.jsx`, pan (`panDrag` → `onPan` → `setView`) re-renders WorldMap on every
pointer move during a pan; `HitAreas` (~393-424) is not memoised and wraps every cell polygon in
a `Tooltip` (each a component with five `useCallback`s and a cloned child), `NodeGroup` (~351-365)
is not memoised and re-runs `useArtBounds`/`nodeBoxes`; `Tiles` (~260-286) and `Contents`
(~368-377) re-render on every `hoverId` change. The pan itself is a `translate3d` on a wrapper
(cheap).

**Why it costs.** Rule 4-6 family (no React work per pointer move; stable props; memo). Only the
wrapper's transform needs to change during a pan.

**Proposed change.** `memo` on `HitAreas`, `NodeGroup`, `Outlines`, `HereGlow`; stable
`onSelect`/`onHover` (`useCallback`); pass `hoverId` only to the parts that draw hover.
Pixel-identical: same elements, fewer renders.

**Risk: low. Size:** ~20-30 lines. **Confidence: medium** (I read the structure, not every
prop's stability).

**Measurement.** Fix the `atlas` scene first; then a pan scene (drag the world 400 px over 2 s)
with React commit counting (the `tick-commits` style counter) and `--ab`.

---

## K6. HeroBannerLayer measures after every render, banners or not

**What.** `HeroBannerLayer.jsx:106-123`: `useLayoutEffect` with no deps does
`box.getBoundingClientRect()`, `querySelectorAll('[data-hero-banners]')`, and per column
`heroAnchor` (document query + `getBoundingClientRect`) and `offsetHeight`. It renders on every
Banners store change (`useSyncExternalStore`) and hero-bar bubble change.

**Why it costs.** Rule 14 (layout read in a layout effect on every render). With no columns it
still reads the box's rect.

**Proposed change.** Return early when `byHero.size === 0` and the stored places are already
empty. Pixel-identical (nothing to place).

**Risk: low. Size:** 2 lines. **Gain: low** (banner-rate). **Measurement:** `notify` scene with
`bench:profile` forced-layout-by-caller.

---

## K7. Limes mark observes every DOM mutation in the body

**What.** `limesMark.js:68-75`: while an open Limes step names a non-mat target, a
`MutationObserver` on `document.body` (`childList, subtree`) re-applies the mark (two
document-wide `querySelectorAll`) on the next rAF after **any** mutation. A busy mat adds and
removes fx elements constantly, so during such a lesson step this is document queries every
frame.

**Proposed change.** Observe only the subtree that can hold the named target (nav, drawers),
or compare the found element before writing. **Risk: medium**: a target appearing in an
unobserved subtree would lose its mark (behaviour change), so the subtree must be proven.
**Gain:** low-medium, lessons only. **Measurement:** no scene; a lesson step plus S2 with
`bench:profile`.

---

## K8. WorldCamera measures after every render on the world side

**What.** `WorldCamera.jsx:105-124`: `useLayoutEffect` with no deps, measuring the room and
screen host with `getBoundingClientRect` after every render while the world side is shown.
**Proposed change:** deps on what the measure depends on (phase, size) plus the existing
resize path. **Risk: low** if the deps are complete (check every input). **Gain: low** (how often
WorldCamera renders was not established). **Measurement:** `atlas` scene, profile forced layouts.

---

## Start-up and load notes (no ranked finding)

- `main.jsx` awaits `preloadGameArt` (critical subset: playmat, tokens, heroes, icon, 4 s cap),
  `loadSpriteFxManifest` and `loadSaveFiles` before mounting React. `AssetPreloader.js` keeps an
  `Image` for each of 756 assets (`public/assets` ~37 MB) alive for the page's life. The landing
  iframe preloads them all again (`landing.jsx:44`). Whether WebView2 serves the iframe's copies
  from memory cache is unknown (Tauri's custom protocol). A title scene with boot marks would
  tell; changing what loads when risks pop-in, so any change is a ticket candidate.
- `DatabaseManager.js` eager-imports ~910 KB of JSON at module load; inherent to the content
  boundary, not a drawing cost. Not worth touching without a boot-mark measurement.
- No `React.lazy` anywhere; Atlas, Encyclopedia, Hall and nine framer-motion users load in the
  main bundle. On Tauri (local disk) the gain is parse/compile time only. Lazy loading would add
  a first-open delay (a look change on first open) unless prefetched right after
  `fg:boot:splashGone`; listed under ticket candidates.
- `FPSCounter.jsx` runs its own rAF loop and a per-second commit in every QA/test build
  (`ReactRoot.jsx:430-439`, `QA_TOOLS`), i.e. the owner's desktop test build, unless the Perf HUD
  is on. Ship builds drop it. Dev tool: note only, but it means test builds never go fully idle.

## Ticket candidates (would change the look or behaviour even slightly)

- **T-K-a: Grey filters on mat Tokens and heroes** (rule 7, filters off the mat):
  `tailwind.css:418-424` `.gi-token-resting { filter: var(--grey-rest) }` and
  `.gi-token-protected`, applied at `MatToken.jsx:597-599` with `transition-[filter]`;
  `MatHero.jsx:16` LIMP_ART_STYLE `filter: GREY_REST`. Replacing with generated grey sprite
  copies (as spriteFx does) needs colour parity with the CSS filter maths and drops the 150 ms
  filter fade, so it is a look change.
- **T-K-b: Atlas cell filters**: `worldMapLayout.js:84-88` LOOK_FILTER (GREY_OFF etc.) put on each
  Tile and Contents div (`WorldMap.jsx` ~260-286, ~368-377). Generated grey copies would need
  parity checks.
- **T-K-c: Task area saturation blend on a full-mat SVG**: `TaskRings.jsx:15,98,106` draws each
  layer as an SVG the size of the whole mat, the first with `mixBlendMode: 'saturation'`
  (non-separable blend: a backdrop saveLayer over its whole area). Sizing each SVG to its groups'
  bounding box should be pixel-identical in theory, but blend edge behaviour must be checked
  with a pixel diff. Measure `--switches --switch-only=rings` on cap128/S2 and the GPU thread in
  `bench:profile`.
- **T-K-d: Lazy-load Atlas / Encyclopedia / Hall code** with a prefetch after `splashGone`;
  measure `fg:boot:*` marks. First-open timing could change.
- **T-K-e: Landing iframe art preload**: let the title's iframe warm only the critical set;
  risk of pop-in on the title mat.

## Scenes to write before measuring

- `title`: plain URL, no `?stress`, wait for the landing scene's ready signal, sample 10 s; boot
  marks; ground-plan measure count (K2, T-K-e).
- Fix `atlas` (`bench/browser/scenes.mjs:87-100,197`: `atlasToggle` clicks
  `#atlas-bubble-target button` and waits for `[data-atlas-screen]`; one of those selectors no
  longer matches, likely after the nav/Atlas changes; not verified) and add an Atlas pan scene
  (K4, K5, K8, K1's Atlas half).
- `hoversweep`: a scripted mouse path across cap128 for 10 s (K3).

## How verified

Read: PERFORMANCE.md (all), bench/README.md 405-654, ARCHITECTURE §3.4 and §5, and the files
cited. Greps: `setInterval|requestAnimationFrame` across `src` (rAF users listed in the summary);
`repeatCount|<animate` in `src/ui` (one hit, WorldMap.jsx:386); `getBoundingClientRect|offsetWidth|
offsetHeight|getComputedStyle|elementFromPoint` across `src/ui` and `src/systems` by file count;
`new Map()|new Set()` module-level in `src/ui` (78 hits, each set/delete/clear checked for the
instance-keyed ones); `@fontsource` in `src` and `cms/src` (no imports); `MatToken`, `MatBoard`,
`TerrainCanvas`, `HallCamera`, `WorldCamera`, `alphaHitTest`, `flagCloth`, `pressRouting`,
`HeroBannerLayer`, `ShopPanel`, `Bubble`, `ParticleOverlay`, `Tooltip`, `groundSheets`,
`worldPicture.worker` read directly. Nothing was edited in the repo.
