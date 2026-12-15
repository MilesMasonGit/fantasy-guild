# Performance — baseline and how to measure

**Baseline first recorded 2026-10-07** on the owner's PC, before the crunch's UI
rework; the engine and drawing baseline files were last re-taken 2026-12-05
(`e831c8607`), and `--compare` measures against them ("measure, don't fix").
Re-record it only on a quiet machine, and say why.

How to keep it fast while building: "Keeping it fast", below the measuring
table. The Performance Envelope (design limits) goes in the GDD §14; its
measurements are "Performance Envelope (2026-10-21)", at the end of this file.

## The machine and conditions

- Intel i7-8700 (6 cores / 12 threads), NVIDIA RTX 3060 (Chrome: ANGLE /
  Direct3D 11, GPU compositing on), Windows 10, Node 24.
- Drawing: headless Chrome with GPU, window 1600 × 1000 at DPR 1, the **perf
  build** (production React plus the measuring harness), CPU at 1× and slowed
  4× (Chrome's throttle, standing in for a slow laptop). 20 s settle, 20 s
  window, 3 windows per scene.
- The screen's ceiling is ~165 FPS (6.06 ms per frame).
- Recorded at `main` `9a07e320`, with the owner's uncommitted Atlas edit to
  `StateSchema.js` in the folder.
- ⚠️ Numbers are machine-specific. Compare only runs from this PC.

## How to measure

| Command | What | Time |
|---|---|---|
| `npm run bench -- --compare` | Engine ticks, no drawing; fails on slower (exit 1) or **different work** (exit 2) | ~2 min |
| `npm run bench:draw -- --compare` | Drawing, perf build, 1× and 4×, all scenes | ~35 min |
| `npm run bench:draw -- --quick` | One quick S2 check (not comparable with full runs) | ~1 min |
| `npm run bench:draw -- --switches --cpu=4` | Cost of each system: S2 with one switch off at a time (`--only=cap128` for another board) | ~13 min |
| `npm run bench:draw -- --only=cap128,camp128,cap256` | The realistic mix at the Token cap: 128, the Starter Camp at 128, 256 | ~6 min per condition |
| `npm run bench:draw -- --only=cap96,heroes12,floor40 --cpu=3.2 --slowdown-target=4` | The Performance Envelope's scenes: one thing turned up on the 128 board (`cap<N>`, `heroes<N>`, `enemies<N>`, `fights<N>`, `floor<N>`, `notify<N>`), with what was on the mat sampled; "Performance Envelope (2026-10-21)", at the end | ~50 s a window |
| `npm run bench:profile -- --scene=cap128 --cpu=4` | Where a frame's time goes: a trace, a CPU profile and the composited layers | ~2 min |
| `npm run bench:drag` | Drag reliability, real mouse input, and frame stalls at pickup, carry and drop | ~19 min |
| `npm run bench:crisp` | Not timing: whether anything animating on the mat changes how still Tokens are drawn (T-145); `--neuter` shows the fault | ~1 min |
| `npm run bench:soak` | Memory soak: the whole page (React, DOM, listeners, canvases) on `cap128` for 30 min, a sample a minute after a forced GC (JS heap, DOM nodes, listeners, EventBus subscribers, documents, renderer memory), the page hidden 5 min in the middle; slopes judged against limits, the hidden phase checked for drawing paused and for pile-ups; `--compare` against `bench/soak-baseline.json`, `--snapshot` diffs two heap snapshots by class | ~32 min |
| `npm run check:perf-build` | Proves the shipped build has no measuring code | ~1 min |
| `node bench/tick-commits.mjs` | React commits and renders each engine tick sets off (S2, dev build), the same engine work every run; `--a=<before> --b=<after>` for an A/B | ~4 min (A/B ~13 min) |
| `node bench/drag-commits.mjs` | React commits, renders and context changes per pickup, carry move and drop (cap128, dev build), the same drags every run; `--a=<before> --b=<after>` for an A/B | ~4 min (A/B ~15 min) |

Details, options and exit codes: [`bench/README.md`](../../bench/README.md).
In the game (dev or perf build): `?stress=realistic` + the Perf HUD, and
`?off=rings,speech` to switch systems' drawing off.

## Keeping it fast: rules for new mat and UI code

What the game does today, and what new code must keep doing. Each rule names
where the code already does it; copy that, don't invent a second way.
(Drafted in `docs/archive/review_v3/R6.md` §8 and `R7.md` §4; rewritten from
the code after brief 60.)

### The budget

- **The rules run 10 ticks a second** (`GameLoop`, a timer); **drawing runs at
  the screen's rate**, 6.06 ms a frame on the owner's 165 Hz screen. A slow
  laptop (the bench's 4× throttle) has a 60 Hz screen, so there the line is
  16.7 ms ("Smooth", defined, below).
- That frame time is shared by script, style, layout, paint and compositing.
  On the mat, **paint and compositing are the first to run out**, not script.
- The engine is far inside its budget (a tick is ~0.3 ms on S2). Almost every
  cost worth finding is in drawing.

### Clocks

1. **Nothing runs every frame unless something on screen moves.** A loop,
   interval or infinite animation stops when it has nothing to show.
2. **One set of clocks, `frameClock.js`** (`src/ui/components/board/`). Never
   start a `requestAnimationFrame` loop or `setInterval` of your own:
   - `onFrame(fn)`: every frame (only for something that truly moves every
     frame, like a ring growing or the order line following the pointer:
     `growRing.js`, `OrderDragLine.jsx`);
   - `onStep(fn)`: ten steps a second, every subscriber in the same frame (the
     work bars, `workBar.js`);
   - `onDue(fn, dueAt)`: each subscriber at its own times, all due ones in one
     frame (hero and enemy sprite frames, a worked Token's loop and chips, floor
     loot's bob).
   Each clock stops when its last subscriber leaves, and **all of them pause
   while the window is hidden or the desktop app is minimised**
   (`setDrawingPaused`, from `src/ui/drawingPause.js`). The game's tick does
   not pause.
3. **Clocks don't go through React.** A sprite frame, a work bar's fill or a
   countdown is written straight to its element (a ref and `element.style`, as
   `AnimatedHeroSprite.jsx` does), never through React state. React state is
   for what the player's choices change.
4. **Write to the page only when pixels change.** A painter remembers what it
   last wrote and skips a write that moves nothing (the stack writer,
   `stackWriter.js`; the work bars step ten times a second, not every frame).

### Moving things and layers

5. **Walkers move by `transform`, standing things by `left`/`top`.** Heroes and
   enemies are placed with `transform: translate(...)` and glide with a
   `transform` transition (`MatHero.jsx`, `MatToken.jsx` for enemies). Other
   Tokens stay on `left`/`top`: a transform on every Token of a busy mat cost
   more in compositing than it saved. Decided by kind, once, at mount.
6. **Never add `will-change: transform`** (or any `will-change` that promotes)
   to a sprite or a mat box: each becomes its own composited layer, and it
   measured 3× slower. The one deliberate use is **`will-change: contents`**,
   which keeps an animation *on the main thread* so it does not promote what is
   drawn over it: a worked Token's wrapper (for its one-off effects), a walker's
   boxes, the spawn pop and the classes listed at `.gi-token-land` in
   `tailwind.css`.
   - **What plays all the time is not an animation.** Kept on the main thread, a
     running animation is a style pass in **every frame**, through its still parts
     too; on the compositor it is a layer, and more for what is drawn after it (a
     pile's bob: 3 layers a pile). A loop, or anything that plays over and over on a
     busy mat, is held poses written on the sprite clock, so a frame where nothing
     changes writes nothing: `fx/clockPoses.js` (a worked Token's loop),
     `fx/strikeChips.js`, `lootBob.js`. A one-off effect may stay an animation.
   - **An animation that ends lets go.** A `both` or `forwards` fill keeps a finished
     animation in effect, and Chrome keeps its layer for as long as the element lives
     (27 New stubs were 27 layers). Put the resting look in the rule and leave the
     fill off (`.gi-stub-new::before`).
   - **Things on phases of their own step on a grid.** A frame that writes anything
     runs Chrome's whole pipeline however little it wrote (a slow Layerize alone is
     about 1 ms at 1× on the 128 board), so forty piles writing whenever they please
     cost nearly every frame (`BOB_PHASE_GRID_MS`).
7. **Filters are the graphics card's work.** Sprite shadows, outlines and the
   effects' tinted and dithered copies are pictures generated from the sprites
   (`src/config/spriteFx.js`), not `drop-shadow` filters or CSS masks (a mask
   measured slower: "Animation batch result"); don't add filters on the mat. Animate a glow's
   `opacity`, never a filter's values; no `transition: filter` "just in case".
8. **Hidden panels draw nothing.** A shut panel or modal renders nothing
   (`if (!isOpen) return null`, as `SettingsModal.jsx` does), so no list, blur
   or animation runs while nobody can see it.
9. **Canvases stay in the mat's own layer.** The ground (`TerrainCanvas.jsx`)
   and the ambient life are CPU-backed 2D canvases with no `will-change`,
   filter, transform or opacity: an accelerated canvas would push every Token
   drawn after it onto layers of its own (`MatPixelLayers.test.js` guards it).
   Big pictures are built **once per Region** (on arrival or a load, and again
   when the mat's fit changes), never in a tick or a frame.
10. **The mat's stacking order is sparse.** Every Token and flag holds its own
    place (`stackPlaces.js`, `createMatStack` in `matLayers.js`); a hover or a
    move rewrites only the boxes that moved. New mat layers go above the Token
    range, in `matLayers.js`, never as ad-hoc z-index numbers.

### React

11. **Events carry what changed; listen narrowly.** Per-Token listeners go
    through `tokenEvents.js` (one bus subscription for every drawn Token,
    routed by `instanceId`). Mutations go through the managers, which publish
    the right events.
12. **Only what changed re-renders.** Mat components are `memo`ised
    (`MatToken`, `MatHero`, `Flag`); handler props are stable (`useCallback`);
    the stores (`useGameState`, `useTokenState`) hand React the last value's
    unchanged parts (`structuralShare.js`), so one changed flag is one redraw.
    A walk step or a sprite frame must not re-render the mat.
13. **Never pass big data as a React prop.** React's development build lists
    every entry of a changed prop; the ground's typed arrays as a prop froze the
    dev game for 2–6 s (`GroundPictureDevCost.test.js`). Hand such data on
    outside props.

### Layout reads and drags

14. **No layout reads in hot paths**: no `getBoundingClientRect`, `offsetWidth`
    or query-then-measure per frame, per pointer move or per tick. Measure once
    and cache: a drag snapshots the drop regions at its start
    (`snapshotDndRegions` in `DndKit.jsx`), since nothing can move them
    mid-drag.
15. **Drags use the shared source.** A new drag source calls `useEntityDrag`
    (it presses the one draggable the provider holds, `ENTITY_DRAG_ID`) and
    holds no dnd-kit hook of its own; dnd-kit re-renders every hook holder on
    every drag change. Anything that follows the cursor reads
    `useDragPointer()` in a small leaf component. Art that changes look while
    any drag is live reads the `gi-dnd-active` class on `<body>` in CSS, not
    React state.
16. **A drop target's `accepts` only screens the kind of thing carried.**
    Whether the drop is legal is the engine's call; `onDrop` returns `false`
    when the engine refuses, and the ghost flies back.

### Proving it

17. **Every change that could cost drawing carries a before and after number**
    from the same scene, build and window size, run back to back (an
    interleaved A/B: `bench:draw -- --ab=<url>`, the build before served from
    its own worktree and port), and says what the
    owner should look at by eye. A run beside other agents' work is noise until
    a control run of `main` agrees ([`bench/README.md`](../../bench/README.md),
    "Reading a timing run on a busy machine").
18. **Anything drawn once per Token is measured at the cap boards**
    (`cap128`, `cap256`) and on S3 (~300 Tokens) before it merges; its cost must
    grow no faster than the Token count.
19. **A new drawn system gets a draw switch** (`src/ui/dev/perf/drawSwitches.js`)
    so `bench:draw -- --switches` and `?off=<name>` can price it.
20. **Dev-only code stays out of the shipped build** (`import.meta.env.DEV`, or
    the `perf` mode for the measuring harness); `npm run check:perf-build`
    proves it.
21. **No `console.log` in hot paths**; use the `logger`, whose debug, info and
    warning lines are silent in the shipped build.

## Engine baseline (`bench/baseline.json`)

Taken 2026-12-05 at `e831c8607` on this PC (medians of the timing runs). Tokens are those on the
mat at the end of the run.

| Scenario | Tokens | tick p50 | tick p99 |
|---|---|---|---|
| S1 quiet hall | 6 | 0.037 ms | 0.128 ms |
| S2 realistic late game | 100 | 0.312 ms | 0.832 ms |
| S3 torture | 302 | 0.764 ms | 2.484 ms |
| S5 rebuild storm | 102 | 0.322 ms | 0.828 ms |
| S6 long idle | 100 | 0.299 ms | 0.680 ms |
| S7 waiting for room | 38 | 0.221 ms | 0.517 ms |
| C240 cap 240, mat about full | 241 | 0.555 ms | 0.907 ms |
| C256 cap 256, mat full first | 250 | 0.586 ms | 1.616 ms |
| FS fishing spots | 9 | 0.126 ms | 0.375 ms |
| SR station waiting for room | 148 | 11.296 ms | 17.475 ms |
| RH respawns and Hall stars | 11 | baseline not yet recorded | baseline not yet recorded |

SR was recorded on its own at `ab20db0e2` (`meta.workChanges` in the file). Its numbers are a
station's whole-mat search for room every tick, before any memo of that search (`bench/README.md`,
"Reading SR"). RH (veins that rest and refill, Oaks that fall to their Stump and grow
back, a Guild Hall whose ranked stars pay lines) has no entry yet: it is recorded on its own once,
on a quiet machine (`bench/README.md`, "A new scenario" and "Reading RH").

Not tick timings: S4 (push storm) worst arrival 8.26 ms, landing drop 0.209 ms (p50), worst
refused drop 0.81 ms, the shrink 26.9 ms; S8 (catch-up hour) plays its 3,600 steps in 1,937 ms.
S8L and S8F hold only a work fingerprint.

Every median but SR's is far inside the 1.5 ms target; two p99s pass it (S3 at ~300 Tokens, C256
at the full mat), and SR passes it on both. Drawing is where the cost is.

## Drawing baseline (`bench/draw-baseline.json`)

The table below is the first baseline, taken 2026-10-07. The file now holds one taken
2026-12-05 at `e831c8607` (perf build, 1600 × 1000, 1× and 4×, the 4× asked of Chrome as 3.2×), medians
of 3 runs, "in budget" again within 6.06 ms:

| Scene | 1×: FPS | 1×: work p50 / p99 | 4×: FPS | 4×: work p50 / p99 | 4×: in budget |
|---|---|---|---|---|---|
| S1 quiet | 165.1 | 0.41 / 2.31 ms | 164.9 | 1.1 / 5.8 ms | 99.3 % |
| S2 realistic | 149.9 | 1.11 / 8.31 ms | 133.9 | 4.91 / 37.31 ms | 59.2 % |
| S3 torture (304 Tokens) | 153.7 | 1.61 / 9.81 ms | 104.6 | 7.1 / 47.71 ms | 46.0 % |
| S2 + Bank open | 149.1 | 1.21 / 8.41 ms | 125.5 | 5.21 / 39.7 ms | 56.8 % |
| S2 + Shop open | 150 | 1.21 / 8.5 ms | 132.1 | 4.71 / 45.71 ms | 60.4 % |
| S2 + notification burst | 150.6 | 1.11 / 8.2 ms | 137.7 | 4.2 / 33.8 ms | 62.6 % |
| S2 + loot burst | 148.1 | 1.71 / 10.4 ms | 107.5 | 7.9 / 53.01 ms | 39.4 % |
| S2 + hero sheet open | 151.1 | 1.1 / 8.11 ms | 128.4 | 5.01 / 40.51 ms | 57.2 % |

The 2026-10-07 baseline: FPS (range of 3 runs) and frame work p50 / p99. "In budget" = frames done
within 6.06 ms.

| Scene | 1×: FPS | 1×: work | 4×: FPS | 4×: work | 4×: in budget |
|---|---|---|---|---|---|
| S1 quiet | 165 | 0.8 / 2.4 ms | 165 | 2.9 / 7.0 ms | 98 % |
| **S2 realistic** | **164** | 2.1 / 8.7 ms | **84** (83–84) | 12.6 / 48 ms | 6 % |
| S3 torture (~310 Tokens) | 159 | 3.2 / 12.9 ms | 26 (25–27) | 40 / 199 ms | 0 % |
| S2 + Bank open | 164 | 1.8 / 6.9 ms | 98 (79–101) | 11.9 / 36 ms | 5 % |
| S2 + Shop open | 164 | 2.0 / 8.4 ms | 81 (79–84) | 14.1 / 50 ms | 4 % |
| S2 + notification burst | 161 | 2.1 / 10.3 ms | 72 (68–79) | 13.7 / 71 ms | 5 % |
| S2 + loot burst | 158 | 3.0 / 10.7 ms | **40** (37–41) | 24.6 / 133 ms | 0 % |
| S2 + hero sheet open | 164 | 2.1 / 8.7 ms | 71 (70–81) | 15.1 / 55 ms | 2 % |

**Reading it:** on this PC the game is at the screen's ceiling. On a slow
laptop (4×) the realistic mat runs at ~84 FPS but almost no frame fits the
6 ms budget, and loot bursts drop it to ~40 FPS.

## What each system costs (S2, perf build, 4×)

Turning one system's drawing off at a time. All on: 79.6 FPS, frame work
13.7 ms (p50). Noise between identical runs: 8 FPS, 1.8 ms.

| System off | FPS | Frame work saved (p50) | Above noise |
|---|---|---|---|
| **rings** (progress / charge / spawn "bubbles") | 125.6 | **8.0 ms** (58 %) | yes |
| **heroAnim** (hero sprite frames) | 104.5 | 3.7 ms | yes |
| **notifications** (toast column) | 107.2 | 3.3 ms | yes |
| particles (particle canvas) | 95.1 | 2.3 ms | yes |
| itemFlight | 88.0 | 2.1 ms | yes |
| alerts | 87.2 | 1.9 ms | yes |
| bin | 82.9 | 1.9 ms | yes |
| enemyAnim, dock, speech, walkDraw | 82–88 | 0.5–1.7 ms | no |
| drawers, background, tooltips, spriteFx | 75–78 | none | no |

**The rings are over half the drawing cost** of a realistic mat, then hero
animation and the notification column. All three are in the owner's UI
rework list — the rework should measure them before and after.

⚠️ Since U1 (brief 10) the Token bubbles are the `bubbles` switch; `rings` now
hides only the Near ring, drawn while hovering or dragging. Today's table, on the
128 board: "Deep optimization (brief 60)", at the end.

## UI rework cost log

One line per UI rework phase (brief 10, brief 30): `npm run bench:draw -- --compare`
before and after, S2 at 4× (perf build). Measure, don't fix.

| Phase | Date | FPS before → after | Frame work p50 before → after (ms) | Note |
|---|---|---|---|---|
| U1 Bubbles | 2026-10-07 | 58.5 → 57.0 | 19.61 → 20.01 | Back-to-back A/B, 3 repeats each: no measurable change. Bubbles are still ~half the frame (96.9 fps with `bubbles` off): S2 at rest keeps its work-cycle and HP bubbles live by design, so hover-only saves little here. |
| U2 Health bars | 2026-10-07 | 57.8 → 55.3 | 19.31 → 20.60 | Stash A/B, 3 repeats each; ranges just touch, so possibly noise. Bars exist only in a fight or on enemy hover. |
| U3 Callouts | 2026-10-07 | 44.7 → 56.4 | 25.0 → 20.4 | The "before" looks like a slow outlier (U2's "after" was 55.3 / 20.60), so read this as no change, not a gain. |
| U4 Sidebars | 2026-10-08 | 56.1 → 55.8 | 19.7 → 20.41 | No change. The wider mat crosses the 2× art step at the bench's 1600×1000 (owner keeps 2×). Drag bench after the grab-by-circle and bin fixes (plain / overlays): flag → mat 94 / 72 %, Token → mat 92 / 100 %, all else 100 %. |
| U5 Shop layout and groups | 2026-10-08 | 52.1 → 53.5 | 21.61 → 21.30 | No change (Shop closed in S2). Shop row → mat 100 % in both drag passes. |
| U6 Top bar, Token Summary, Upkeep | 2026-10-08 | 55.4 → 46.7 / 60.3 | 19.5 → 23.5 / 17.6 | Two after-runs disagree; read as noise (the summary does nothing per frame while shut). Bench boards lift the new 80-Token cap so they keep measuring the same load. |
| U7 Token inspection | 2026-10-08 | 50.9 → 57.3 | 22.1 → 19.6 | No change (popup closed in S2; the before run was noisy, 47–66 fps). |
| U8 Motion and polish | 2026-10-08 | 41.7 → 59.9 | 26.21 → 18.51 | No change; the before run was a slow outlier. S2 has almost no spawns, so the spawn pop-out's own cost isn't measured here (`spawnMotion` switch exists for that). |
| H1 Hero bar | 2026-10-08 | 63.9 → 83.0 | 17.21 → 13.11 | No change: the before run was slow (another agent's worktree busy; it flagged S2, shop, notify, loot and inspect at 4×, the after run flagged bank and S3 instead). S2 keeps every level-up as a bar bubble now. Drag bench after (plain / overlays): hero dock → mat 100 / 100 %, flag → mat 92 / 92 %; no failure had a bar bubble under the pointer. |
| H2 Hero panel | 2026-10-08 | 48.0 → 61.4 | 47.36 → 18.61 | No change: the before run had one stalled window (10.8 fps; the other 85.2) with another agent's work loading the machine (~40 % CPU with the benches idle), and S2 keeps the panel shut. Drag bench after (plain / overlays): hero dock → mat 100 / 100 %, flag → mat 94 / 78 %, Token → mat 90 / 100 % (plain misses were a neighbouring Token picked up), Bank item → dock hero 100 / 100 %. |
| H3 Work rules panel | 2026-10-08 | 62.6 → 69.3 | 17.65 → 16.15 | No change: no draw scene opens the rules panel, and both runs were slow against the baseline on every scene (other agents' work loading the machine; the engine bench showed the same uniform slowdown at H2's code). Drag bench after (plain / overlays): hero dock → mat 100 / 100 %, flag → mat 88 / 70 %, Token → mat 84 / 100 %, all else 100 %. Every flag miss was a press landing on a neighbouring hero or Token, or under the mat's top bar; none touched the bar or the panel (closed throughout). |
| H4 The flag | 2026-10-08 | 62.5 → 59.5 | 17.65 → 19.05 | No change: the flag lost two elements (gear, idle chip; 36 fewer DOM nodes in S2), which cannot add cost; other agents kept the CPU at ~46 % with the benches idle. Drag bench after, two runs (plain / overlays): flag → mat 94 / 68 % and 86 / 74 %, hero dock → mat 100 / 100 %; every flag miss was a Token or a neighbouring hero picked up (T-105, T-106). |
| H1/H2/H4 eye-check fixes | 2026-10-08 | 48.1 → 64.8 | 22.25 → 16.70 | No change: both runs were far below the baseline (84 fps) on every 4× scene with another builder's benches loading the machine; S2 + hero sheet open 54.3 → 51.3 / 20.61 → 22.36 and S2 + Bank open both noise-sized. The flag drag's green dots are worked out once per pointer move (one pass over the mat's Tokens through `Flags.pinRefusal`): 0.011 ms a call with 11 Tokens in the game, so about 0.1 ms at the 80-Token cap. Drag bench after, two runs (plain / overlays): flag → mat 94 / (run aborted) and 90 / 84 %, hero dock → mat 100 / 100 %; every flag miss was a Token or a neighbouring hero picked up at the press (T-105, T-106), before any dot is drawn. The first run aborted because the bench took the hero panel, now left open beside the Bank, for the Bank itself; `BANK_OPEN` in `bench/browser/scenes.mjs` now leaves the hero panel out. |
| H3 v2 Work rules grid | 2026-10-08 | 51.9 → 74.7 | 20.81 → 15.00 | No change: the drawer is shut in every draw scene and renders nothing while shut (no drop target, no subscriptions); both runs shared the machine with other agents' benches (the before run was cut short after S2 at 4×; the after run's S3 at 1× read 107 fps, 154 fps on a lone re-run). Drag bench after (plain / overlays): hero dock → mat 100 / 100 % with 8 heroes beside the new button, flag → mat 90 / 88 %, Token → mat 84 / 96 %, Token → bin 100 / 96 %, all else 100 %; no miss touched the button or the drawer (neighbouring Tokens or heroes picked up, or a press under a bar hero's head). |
| O3 Catch-up bar and summary | 2026-10-08 | 61.6 → 49.0 | 18.15 → 24.41 | No change expected or claimable: neither is on any scene (both exist only during and after a catch-up). Back-to-back A/B with two other agents' draw benches running the whole time; the after run's two S2 repeats were 29.5 and 68.5 fps. The bar is a translucent full-screen cover (`bg-black/75`) over a mat that is not animating (the UI is quiet during a catch-up), moved only by `transform`; in the dev page it drew ~18 frames a second during a catch-up, one per 50 ms slice. The summary keeps the same cover over the live mat until closed. |
| O3 eye-check fixes | 2026-10-08 | 53.8 → 58.3 | 20.66 → 18.86 | No change expected or claimable: the summary is on no scene (it exists only after a shown catch-up). Back-to-back A/B, source stashed for the before run; the machine was busy (both runs took ~23 min). The new entrance animates only the summary's rows, opacity and transform for 220 ms each, staggered 35 ms (capped at 14 rows), then the class comes off; nothing is laid out again. The panel keeps the bar's translucent cover over a live mat until closed. |
| O3 second look | 2026-10-08 | 56.2 → 63.1 | 19.61 → 17.70 | No change expected or claimable: the summary is on no scene (it exists only after a shown catch-up). Back-to-back A/B in a worktree while other sessions loaded the machine (CPU ~36 % busy with nothing of ours running); both runs REGRESSED against the baseline at 4×, the before run worse. The summary now draws Item Bars (EntityRibbon): a hovered bar scales its 32 px sprite to 2× and crossfades two count spans, opacity and transform only; the confirmation swaps the two buttons for two others. Same translucent cover over the live mat until closed. |
| D2 Hit-testing (brief 50) | 2026-10-09 | 76.7 → 55.0 | 14.41 → 20.95 | No change. The after run read slower on every busy scene at 4× alike (S3, Bank, Shop, notify, loot too) on a busier machine (it took 40 min against 23); an interleaved A/B minutes later (`--ab`, A,B,B,A, at 4×) read D2 58.8 fps / 18.95 ms against the build before it 59.0 / 19.16 ms on S2 (S3 17.4 / 16.3 fps, Bank 64.5 / 63.1 fps). At 1× nothing moved (S2 work 2.00 → 2.01 ms). D2 changes the press path (once per press) and the mat cell's overflow (clip, not hidden); the last press fix (`2a60ee69`) is press-only and was not in the measured build. |
| D3 Redraws (brief 50) | 2026-10-09 | 55.0 → 62.0 | 20.95 → 18.11 | No change. The compare run flagged S2, S3, Bank, Shop, loot and hero sheet at 4× against the 2026-10-07 baseline (84 fps on S2, which no run this week has read), and S3's in-budget share at 1× (79.3 %; D2's run read 80.9 %). Interleaved A/Bs straight after against the build before D3 (`e25a0b2d`; `--ab`, A,B,B,A, at 4×), D3 / before: S2 60.3 / 60.0 fps (work 19.05 / 19.01 ms), Shop open 57.0 / 60.8 fps and on a second A/B 57.3 / 57.2, loot 32.3 / 30.5, notifications 53.1 / 52.0. At 1× S2 work 2.06 ms, 99.6 % in budget. No draw scene drags. |
| P2-1 Cycle ring (brief 60) | 2026-10-10 | 55.3 → 68.0 | 21.30 → 16.15 | cap128 at 4×, not S2: interleaved A/B against the build before (`86fbf8ad`), A,B,B,A twice, every window at a delivered 4.07–4.89×; within 16.7 ms 35.3 → 51.8 %. At 1× 2.65 → 2.35 ms, 98.7 % within 6.06 ms both. The rings step together ten times a second instead of each on its own frames; the `bubbles` switch still saves ~1 ms at 1× (see "P2-1 result"). |
| P2-2 Tutorial beacon (brief 60) | 2026-10-10 | 77.9 → 82.7 | 14.01 → 12.35 | Interleaved A/B against the build before (`a0a3edf1`, served from its own folder), A,B,B,A, every 4× window at a delivered 4.07–4.86×. cap128 at 4× 69.5 → 75.9 fps, 16.66 → 14.25 ms, within 16.7 ms 49.9 → 56.7 %; the new `hall` scene (both beacons showing) 117.2 → 125.8 fps. At 1× S2 2.35 → 2.10 ms and cap128 3.11 → 2.41 ms (a second cap128 A/B: 2.25 → 2.06 ms). The two beacons no longer query the page every frame: 43.6 ms/s (4.4 % of the 4× main thread) became ~7 ms/s on the step clock (see "P2-2 result"). |
| P2-4 Shut notification column (brief 60) | 2026-10-10 | 73.2 → 88.8 | 15.36 → 11.86 | cap128 at 4×: interleaved A/B against the build before (`a0a3edf1`, a snapshot of it served from the scratchpad), A,B,B,A twice, every window at a delivered 3.87–4.86×; within 16.7 ms 54.7 → 67.8 %. At 1× 2.46 → 2.06 ms. notify at 4× 67.8 → 94.8 fps, 14.41 → 11.46 ms. The shut column draws no toast; composited layers 62 → 53 (see "P2-4 result"). |
| A6 Atlas screen (brief 70) | 2026-10-10 | n/a → 83.3 | n/a → 16.25 | No change claimable, and no before run: it failed to build while the main checkout's `node_modules` was damaged, and the after run shared a machine at ~53 % CPU with other agents (S2 at 1× read 164.4 fps / 2.8 ms against the baseline's 163.7 / 2.1; S3, Bank, Shop, loot and notifications at 4× all far below the baseline alike, the engine bench 1.3–2.7× slower on every scenario with the same work). What A6 adds to a draw scene is one more bubble in the menu (a static button); the Atlas is an overlay over the mat column that no scene opens, and it renders nothing while shut. `MatCap.matCap()` now reads one rank from the state on each call. |
| A10 Fixed and movable Tokens | 2026-10-10 | 41.7 → 53.7 | 29.56 → 21.21 | No change. The marker is one `::after` ring on each movable Token's hit circle (no element, shadow, blur or animation; DOM 1596 → 1583), and fixed Tokens drop the hover hop. The `--compare` before run was noisy at 4× (windows 24.7 and 58.7 fps); a back-to-back re-run at 4×, three windows each, read 50.1 → 50.0 fps, work p50 23.01 → 22.60 ms. At 1× 159.4 → 163.7 fps, work p50 3.06 → 2.75 ms. Other agents' benches kept the machine at ~50 % CPU. Drag bench after: every kind 100 % in both passes (one Token → bin skipped, off screen); it never picks a fixed Token on S2. |
| P2-3 + P2-6 + P2-8 (brief 60), merged | 2026-10-13 | 53.7 → 107.4 | 21.21 → 9.50 | S2 at 4× on `main` `0198aa76`, `bench:draw --compare` against the Oct-7 baseline: in budget 6.1 % → 31.1 %, work p99 48.4 → 35.3 ms, no scene regressed. The before side is the A10 row above (a different day's build), not an interleaved A/B, and the machine carried 13 Chrome and 15 Node processes, so read the size of the gain loosely; the engine bench's work check passed on each of the three. Each slice's own A/B is in its result section below. |
| Brief 180 G3 Generated grass | 2026-10-17 | 107.3 → 101.9 | 10.7 → 11.6 | Within tolerance at 4×; at 1× the compare flagged S2 work 1.71 → 2.10 ms against the Oct-16 baseline, but interleaved S2 runs at 1× read `main` 2.25 / 2.31 ms and the branch 2.35 / 2.35 ms (fps 149.7 / 151.5 against 148.7 / 148.7): about +0.05–0.1 ms, within noise. The ground is built once per Region (45–76 ms on arrival), never per frame; engine work check same. |
| Brief 180 G4 Every biome generated | 2026-10-17 | 98.2 → 98.8 | 12.0 → 12.0 | Interleaved against `main` (with G3) on S2: 1× work 2.40 → 2.35 ms, 4× 98.2 → 98.8 fps; level. Mountain and Coast now generated (plan + picture up to ~76 ms on arrival, Mountain + Coast), still once per Region; engine work check same. |
| Brief 180 G5 Water in every Region | 2026-10-18 | level | level | Engine work check same (timings matched a control run of `main`). Ground build per Region 30–55 → 40–70 ms (lake with river the most), once per Region; layout 1–2 → 2–9 ms. |
| Brief 180 G7 Placement + G6 Blended borders (combined, not yet merged) | 2026-10-18 | S2 4×: 99.8 → 101.5 | 11.30 → 11.55 | Interleaved A/B against `main` (with G5), all scenes within ±1.3 % fps at 1× either way; level. The compare against the 16 Oct baseline read 5–10 % slower on every scene including Bank and Shop (machine state, confirmed by the A/B). Blend adds about 5–12 ms to a two-biome ground build, once per Region. |
| Brief 190 P1 ground look + P3 ambient life (combined, not yet merged) | 2026-10-18 | S2 1×: 164.4 → 162.1; 4×: 113.5 → 111.0 | 1×: 1.85 → 2.06; 4×: 10.26 → 10.45 | Interleaved A/B against `main` (`e4731f11`, which lacks G6 and G7), A,B,B,A, every 4× window at a delivered 4.1–5.0×; within tolerance at both. Per effect, perf build at 1920×1080 on the QA dev Regions (1×, traced, all on against each off): the water shimmer costs ~11 ms/s of GPU raster; clouds, birds and particles 5–10 ms/s of main thread each, inside the noise; gusts and the lava pulse nothing measurable; every frame within 6 ms, as on `main`. Headed Firefox level with `main` too. ⚠️ **The owner's lag was the dev build only**: React 19.2's development build lists every entry of a changed prop in its performance timeline, and the ambient life was handed the ground picture (the plan's arrays, ~4 million entries) as a prop, so every new plan (a QA biome click, a load, a Ground tuner slider) froze the dev game 2.4–3.1 s in Chrome, 5.6–5.9 s in Firefox; with the picture handed on outside props, 77–188 ms, as `main` (`GroundPictureDevCost.test.js`). Never pass large typed-array objects as React props. `bench:crisp`: the ambient life adds no layer; clouds and birds change the Tokens under them (by design); its spawn, turn and quest cases fail on `main` as well (Chrome 155). |
| T-137 tinted copies: the method (2026-10-21) | 2026-10-21 | cap128 1×, all 130 Tokens flashing white every 240 ms: generated pictures 154.0 / 153.5, CSS mask 125.7 / 111.2 | pictures 1.6 / 1.8, mask 1.7 / 1.7 (p99 21–24 against 38–64) | Built both ways first (scratch harness, dev build, A,B,B,A, traced): the mask took 313–400 ms/s of GPU work against 214–221 and 159–249 ms/s of style against 128, with 2 and 24 long frames against none; at 4× both drown (9–12 against 4–6 fps). **Pictures chosen**; the mask path is gone. Cost: 1.76 MB more in the shipped build (white, gold and green tints of every mat sprite; full-colour and white dithered copies of enemies and items: 4,770 small PNGs), drawn once by the generator. See "Animation batch result". |
| T-137 effect 5 crisp flight | 2026-10-21 | 24 flights in the air on S2, 4×: 77.0 → 103.0 | 14.61 → 9.30 | Scratch A/B of perf builds just before and after the change, A,B,B,A, delivered 4.6–5.2×; within 16.7 ms 60.4 → 79.6 %. At 1× 1.90 → 1.41 ms. On the `loot` scene (30 drops every 3 s, collected, flying to their stubs) no change: 4× 46.7 → 47.7 fps, 19.75 → 19.91 ms; 1× 2.56 → 2.30 ms: the flights are a small part of that scene. |
| T-137 + T-154 + T-155, the whole batch | 2026-10-21 | S2 4×: 115.5 → 111.0; cap128 4×: 102.0 → 98.2 | S2 9.21 → 7.80; cap128 10.26 → 9.36 | Scratch A/B against the batch's base (`d4440d63`), perf builds, A,B,B,A, delivered 4.4–5.1×. Median work down, the slow end up: p95 S2 21.1 → 24.6, cap128 25.2 → 29.5 ms; within 16.7 ms S2 87.6 → 84.4 %, cap128 79.3 → 78.5 %. At 1× p50 S2 1.41 → 1.06, cap128 1.66 → 1.30 ms, at the screen's ceiling. The effects' own switches on cap128 (`?off=tokenFx`): 4× 96.7 → 107.5 fps, 9.71 → 7.86 ms with them off, but the throttle delivered 4.6–5.0× against 4.9–5.0×; strike chips alone (a build without them) 9.51 → 8.61 ms, which per delivered slowdown is level (1.81 against 1.79 ms per ×). At 1× either is 0.1 ms or less. Confirm with `bench:draw --compare`. |
| T-154 pickup flight | 2026-10-21 | n/a | n/a | Pickups only (scratch harness, real mouse input, cap128, 24 Token pickups a side, perf builds without and with the flight, A,B,B,A): 1× longest frame from the move that starts the drag to 250 ms after, median 6.3 → 6.3 ms, worst 66.7 → 12.2 (cold first drags of a run), pickups with a frame over 16.7 ms 3 → 0; 4× 54.6 → 60.7 ms (one 165 Hz frame), long animation frame median 54.6 → 54.5 ms. No hitch back. Confirm with `bench:drag -- --board=cap128` both ways. |
| Brief 210 batches A and B (top bar 76 px on the Region banner, names below, movable ring and quest glow and tutorial beacons removed, forbidden-only drag tint, five loot effects off, pickup measure) | 2026-10-23 | S2 4×: 112.9 → 112.2; loot 4×: 48.0 → 59.0; S3 4×: 39.3 → 45.8 | S2 4× 8.60 → 7.16; loot 4× 19.21 → 16.05 | `bench:draw --compare` on `main` b0528da0 against `draw-baseline.json` (2026-10-22 01:00), quiet machine, no agents: no regression anywhere; loot, bank, shop, inspect cheaper at 4×. ⚠️ The draw boards pin the old 11 × 0.64 mat, so the bigger on-screen mat (12 × 6.5) is not in these numbers. |
| Brief 210 batch D (calmer Hall sky, Effects popover, pixel Inspect panel, the camera glide) | 2026-10-24 | 1×: S2 165.0 / 165.1, hall 165.1 / 165.1, hallglide 158.1 / 157.6; 4×: hall 164.9 / 164.9, hallglide 76.4 / 89.9 | 1× S2 1.26 / 1.15, hall 0.55 / 0.46, hallglide 0.81 / 0.60 | A/B, A = branch `67cd9608` (glide + panels), B = `main` `02cb806b` served on a port, medians of A,B,B,A, quiet machine. The glide costs frames only while it moves (4× toggling every 1.5 s: 90 → 76 fps, still above 60); at rest the Hall draws as before. S2 4× on A failed to measure (Chrome delivered >5×). Earlier, D1's linear sky drift: hall work p50 0.60 vs 0.60 ms, DOM 342 → 284. |
| Brief 210 F2 the work plate (charge floaters off) | 2026-10-24 | 3.2× (4× target): cap128+16 heroes 68.5 → 75.7; S2 mix at cap 128 115.3 → 128.9; 1×: level (164.4 / 163.4, 164.9 / 165.0) | 3.2×: 16.45 → 14.66, 8.96 → 4.90 | A/B, B = `main` dbfc370b served on a port, A = branch 27ab6bd3, medians of A,B,B,A, one run each, Systems director's agents idle. The plate is cheaper than the floaters and bars it replaces. Caveat: `main` had one skill-loop commit the branch lacked. |

## Drag baseline (`npm run bench:drag`, perf build, S2, 50 drags per kind and pass)

Re-taken 2026-10-09 in the drag deep-dive (brief 50): after briefs 10 and 30,
before its hit-testing fixes (D1, `5207889e`), and after them (D2: `c1d32ef2`,
then `2a60ee69` and a diagnostics re-run, 100 % every time).

| Drag | Plain: D1 → D2 | With bubbles showing: D1 → D2 |
|---|---|---|
| hero dock → mat | 100 → 100 % | 100 → 100 % |
| flag → mat | **92** → 100 % | **86** → 100 % |
| Token → mat | **86** → 100 % | **98** → 100 % |
| Token → bin | 100 → 100 % | 100 → 100 % |
| bin → mat | 100 → 100 % | 100 → 100 % |
| Shop row → mat | 100 → 100 % | 100 → 100 % |
| Bank item → hero | 100 → 100 % | 100 → 100 % |

The first baseline (2026-10-07, before the UI rework), plain / bubbles: hero dock
100 / 90, flag 94 / 74, Token → mat 100 / 82, Token → bin 98 / 100, bin → mat
100 / 98, Shop 100 / 82, Bank 100 / 100 %.

The D1 misses: a hero's see-through pixels refusing the press (T-105); flags
wholly over Token bodies, which ruling B5 left with nothing to press (now their
cloth takes it, T-130); the mat scrolled 30 px under the top bar by focus; and
the bench pressing where the game's rules give the press to something else
(Token bodies measured by their art box, bigger since brief 10; the top Token
rather than the nearest centre; bubbles, flags and heroes drawn over a flag).
D2 fixed the first three in the game and brought the bench's press points in
line with the game's rules ([`bench/README.md`](../../bench/README.md), fairness
rules). A flag wholly under things drawn in front of it (a worked Token is drawn
above every resting flag) cannot be pressed on the mat by anyone; the bench
passes it over and names what covers it. Seen with bubbles showing in each D2 run
(8, 20 and 14 of the 50 picks passed one flag over); in the run that recorded it,
a worked Token's round body, drawn in front of the flag, covered all of its cloth.

**Frames per drag phase** (D2 run, plain pass): the longest frame of 50 drags /
the median drag's longest, in ms, and in brackets how many of the 50 drags had a
frame over 16.7 ms.

| Drag | pickup | carry | drop |
|---|---|---|---|
| hero dock → mat | 55 / 24 (50) | 36 / 6 (1) | 36 / 24 (50) |
| flag → mat | 42 / 24 (50) | 12 / 6 (0) | 37 / 18 (49) |
| Token → mat | 42 / 30 (50) | 12 / 6 (0) | 43 / 24 (50) |
| Token → bin | 43 / 30 (50) | 36 / 12 (3) | 42 / 24 (50) |
| bin → mat | 36 / 30 (50) | 6 / 6 (0) | 49 / 30 (50) |
| Shop row → mat | 43 / 30 (50) | 18 / 12 (2) | 49 / 36 (50) |
| Bank item → hero | 49 / 36 (50) | 42 / 12 (5) | 55 / 24 (50) |

Reading: every pickup and nearly every drop has a frame over 16.7 ms, typically
24–36 ms and up to ~55 ms, in the perf build at 1× (T-033, the drag deep-dive's
D3). Carrying is smooth. The bubbles pass reads the same. In the D1 run carrying
stuttered more over the bin, the Shop and the Bank (a frame over 16.7 ms in 19,
29 and 47 of 50 plain drags; 34, 31 and 28 with bubbles); in the three D2 runs it
fell to 0–10. Not explained: D2's only change on that path is the mat's cell no
longer being a scroll container (`overflow-clip`). Re-measure before relying on it.

**D3 findings (brief 50, 2026-10-09).** Re-measured first, at `e25a0b2d` (full
run, plain pass): every kind had a frame over 16.7 ms in 47–50 of 50 pickups and
44–50 of 50 drops; carrying stalled in 0–8 of 50 drags (the bin 8, the Bank 5),
so D2's carry figures hold. What the long frame was, from CPU-profiled traces of
real drags (the perf build with source maps) and React's own commit log (dev
build): about 90 % JavaScript, forced layout and style under 2 ms. dnd-kit
changes its internal context three or four times per pickup and per drop (the
drag starts, the dragged node is measured, the first target is found; the same
at the drop), and each change re-rendered every component holding a drag or drop
hook: each of ~105 Tokens in full, about 1,000 components a change, with 8 mat
heroes, 8 flags, 8 hero-bar figures (whose reorder slots re-measured their
layout), the bin, and with a drawer open the Shop rows, Bank tiles and tabs, the
hero column and sheet. Besides: clearing the hover at pickup, and the moved Token
at a drop, re-ranked the mat's dense stack order and redrew 17–97 Tokens;
dnd-kit's drop-target boxes re-read the scroll position of every scrolling box
around each target, the page's included, on every collision check (~7 ms of a
traced pickup, ~50 ms with the Bank open), and measuring the targets at pickup
walked their ancestors once more; the notification column re-measured every
toast at drag start and end; a Shop purchase redrew the catalogue and the toasts
in the drop's own frame. Carrying was already smooth: R7's per-move costs had
been fixed before D3.

**What D3 changed** (ten commits, one cause each, each held by a render-count or
layout-read test: `src/tests/DragRedraws.test.js`, `DragRedrawsDrawers.test.js`,
`DragCollisionReads.test.js`, `DragDropAftermath.test.js`): a drag redraws only
what changes look (the thing in the hand, the target under it, the bar's
insertion gap). Each draggable is a thin shell holding the drag hook around a
memoised body; every mat Token is picked up through one shared drag source
instead of each holding its own; the stack order is written straight to the
Tokens' z-index; drop targets are measured once at pickup from their own boxes
and corrected only for boxes that scroll during the drag; the page itself is
never auto-scrolled (the drawers' lists still are); the notification column and
the Shop catalogue redraw after a drop's frame instead of in it. Look and
behaviour unchanged.

**After D3** (`7773c43c`, S2, plain pass, same format as above):

| Drag | pickup | carry | drop |
|---|---|---|---|
| hero dock → mat | 36 / 6 (2) | 42 / 6 (2) | 18 / 6 (1) |
| flag → mat | 12 / 6 (0) | 6 / 6 (0) | 18 / 6 (1) |
| Token → mat | 18 / 12 (3) | 7 / 6 (0) | 18 / 12 (5) |
| Token → bin | 18 / 12 (1) | 18 / 6 (1) | 12 / 6 (0) |
| bin → mat | 12 / 6 (0) | 12 / 6 (0) | 12 / 6 (0) |
| Shop row → mat | 12 / 6 (0) | 12 / 6 (0) | 24 / 12 (11) |
| Bank item → hero | 36 / 12 (9) | 36 / 6 (2) | 55 / 12 (6) |

With bubbles showing, pickups stall in 0–10 of 50 drags (Bank 10, Token → mat 7)
and drops in 5–13 (Token → mat and Shop 13). The bench's screen refreshes at
165 Hz, so frames come in steps of ~6 ms: 12 ms is one missed refresh, 18 ms two.
S2 with nobody touching it: 3 frames over 16.7 ms in a minute (0.03 %).

S3 (~320 Tokens), plain pass: the median drag's longest frame in ms (drags of 50
with a frame over 16.7 ms), before D3 (`e25a0b2d`) → after (`7773c43c`):

| Drag | pickup | carry | drop |
|---|---|---|---|
| hero dock → mat | 73 (50) → 12 (12) | 30 (50) → 12 (9) | 67 (50) → 24 (46) |
| flag → mat | 73 (50) → 12 (24) | 12 (18) → 12 (6) | 67 (50) → 24 (42) |
| Token → mat | 79 (50) → 24 (47) | 12 (13) → 12 (8) | 73 (50) → 24 (48) |
| Token → bin | 79 (50) → 18 (50) | 36 (50) → 12 (20) | 61 (50) → 18 (41) |
| bin → mat | 79 (50) → 12 (19) | 18 (26) → 12 (13) | 67 (50) → 18 (46) |
| Shop row → mat | 79 (50) → 12 (11) | 30 (50) → 12 (12) | 73 (50) → 24 (49) |
| Bank item → hero | 85 (50) → 18 (38) | 37 (50) → 12 (10) | 61 (50) → 18 (42) |

S3 runs drift with the machine: the run above read worse than one at `ee9a5b5a`
an hour earlier, yet an interleaved A/B of those two builds straight after
(A,B,B,A, 25 drags a side) read `7773c43c` equal or better on every kind and
phase (pickups stalling in 8–37 of 50 drags against 10–44, drops 26–46 against
31–50). S3 with nobody touching it has 28 frames over 16.7 ms a minute (0.29 %);
while carrying after D3, 0.3–0.8 % of frames (before D3, 0.6–14 %).

**What remains** (T-033), traced at `7773c43c` on S3 (four Token and four Bank
drags, CPU profiler on, so times read a little high). The pickup is one task of
16–26 ms: React's pickup render and effects 8–14 ms, of which ~4 ms is React
walking the whole tree for dnd-kit's context changes (at most ~90 components
render a commit now, against ~1,000 before D3), then restyling 200–420 elements
4–8 ms and layout ~2 ms. The drop is one task of 25–42 ms: restyling 330–1,190
elements 7–15 ms (the stack order rewritten to the Tokens' z-index: the ranks are
dense, so one Token moving re-ranks many), React's drop work 6–9 ms, layout 2–5
ms. With the Bank open, dnd-kit spends ~8 ms of each pickup measuring the drop
targets and the scrolling boxes around the dragged item, and equipping opens the
hero sheet inside the drop's task (~5 ms). The tutorial beacon's box read every
frame (T-131) takes 4–6 ms of each pickup's and drop's window. On S2 the same
costs are smaller and mostly fit in a frame. Next, by size: a sparse stack order
(ranks with gaps, so moving one Token rewrites one), then fewer dnd-kit context
changes per drag or a provider that wraps less of the tree.

## Owner certification run (2026-10-07)

The owner ran the certification checklist
(`docs/archive/certification_checklist.md`)
on their PC: dev build, Chrome 154, 1920 × 953, a 163.9 Hz screen. ⚠️ At
163.9 Hz a perfect frame is 6.10 ms, just over the 6.06 ms line, so the HUD's
"≤ 6.06" frame figure reads ~42 % even when nothing is late; use **frame work**
and **missed refreshes** instead.

| Check | Target | Result | |
|---|---|---|---|
| A4 busy board (S2), 5 min hands off | ≥ 99 % in budget, no freezes | **99.1 %** frame work in budget; 0.2 % refreshes missed; 0 long frames; worst 1-in-1,000 frame 12.2 ms | ✅ |
| A4 mat redraws | ≤ 1 / s | 5.1 / s own renders (9.5 subtree) — not measurable as specified (heroes always walk on a stress board); the review measured ~40 | ⚠️ |
| A7 torture board (S3, ~320 Tokens) | ≥ 95 % in budget | **83 %** frame work in budget (the perf build at 1× gives 87 %); longest frame 66 ms | ❌ known: crunch optimization / Envelope |
| A6 a kill on S3 (the old CR3-250 stall) | no freeze | Owner saw none; game tick max **5.9 ms** with 4 kills (was 120–220 ms per kill) | ✅ fixed |
| B1 pick up / drop, S2 | — | **~90 ms pause at every pickup**, ~60 ms at every drop (owner saw "a slight hitch at the start of the drag"); 226 ms / 177 ms on S3 | ❌ T-033 |
| B2 carrying over the dock, S2 | — | the mat redraws ~115×/s while a Token is carried (9×/s otherwise); 6 % of frames over 16.7 ms (judder) | ❌ T-033 |
| B4, B5, B8, C1–C6, D1–D4, E1 | the fixed behaviour | all as intended (the old review's bugs CR3-100, 300, 401, 405, 409, 450, 451, 010 confirmed fixed by eye); a quick flick lands where released | ✅ |
| B3 | — | skipped: describes the retired Vault-era design | — |
| F, G (engine bench, 60-min soak) | — | F done by the director the same morning (above); G skipped | — |

Owner ruling from B6/B7: a mat Token or flag dropped over the Shop drawer or
the hero sheet **lands on the mat underneath**; that is the intended behaviour.

The pickup/drop stalls are dev-build numbers (React's development build
re-renders several times slower than players see), so players get a smaller
hitch: in the perf build `bench:drag` measured ~24–36 ms frames at pickup and
drop before D3, and after it a typical S2 pickup or drop has no frame over 12 ms
(Drag baseline, above). In the dev build itself (`bench:drag -- --dev`, S2, 15
drags per kind, back to back, 2026-10-09) the median drag's longest pickup frame
went from 164–212 ms before D3 to 12–24 ms after, and the drop's from 55–127 ms
to 18–36 ms.

## Deep optimization (brief 60): ranking and plan, 2026-10-09

**Owner rulings (2026-10-09):** the must board is the **128-Token board**
(the Starter Camp and 256 are reported, not gated); the cycle ring uses the **cheap version now**,
and bubble styles get a later design pass for a polished look at a stable
framerate. The owner also expects terrain (brief 80) to be static, not
animated, so it stays cheap, and hopes static Tokens can yield more gains.


Brief 60 P1: the post-rework game re-measured, the causes of drawing cost ranked,
and the P2 plan. Branch `crunch/optimize`: measured at `b5c313a6` (brief 50 on top
of the old `main`) in the morning and at `0a304871` (current `main` merged in:
briefs 40 and 50, T-120, T-129, A9) in the afternoon. **The merge did not change
what a frame costs**: an interleaved A/B at 1× on the 128 board (A,B,B,A twice)
read 3.46 ms frame work p50 on both builds (156 / 151 fps). **The Token cap is
128 and does not grow** (`MatCap.BASE_TOKEN_CAP`, `src/systems/board/MatCap.js`);
the 256 board is a stress board, measured for the record.

New tools for it (bench/README.md): the cap boards `cap128`, `camp128` and
`cap256` (`?stress=` in game, `--only=` in `bench:draw`, `--board=` in
`bench:drag`); `bench:draw` reports frames within 16.7 ms, frame work p95 and the
1-in-1,000 frame interval, and runs `--switches` on any one board;
`npm run bench:profile` (a trace, a CPU profile and the composited layers of one
settled scene, mapped to `src/` lines); and the delivered-slowdown check below.

### "Smooth", defined

On the perf build at **4× CPU slowdown** (the crunch plan's slow laptop), 1600 ×
1000, hands off, `bench:draw`'s 20 s settle and 20 s window, the median of three
windows (or of an interleaved A,B,B,A pair), each window at a delivered slowdown
within 25 % of 4× (see "Chrome's throttle", below):

1. **≥ 95 % of frames' work within 16.7 ms** (the `≤16.7 %` column).
2. **Frame interval p99.9 ≤ 33.4 ms**: at most one frame in a thousand misses two
   or more refreshes of a 60 Hz screen (`interval p99.9`).
3. **Picking up and dropping** (`bench:drag -- --cpu=4` on the same board, plain
   pass): the median drag's longest frame ≤ 33.4 ms at pickup and at drop, for
   every kind.

The **must** is the realistic board at the cap, **`cap128`** (130 on the mat
with the Hall and a quest). The Starter Camp at that cap (`camp128`, 155 on the
mat) and the 256 stress board (`cap256`, 258) are measured against the same lines and
reported, not gated (owner questions below).

Why these lines:
- **16.7 ms, not 6.06.** 4× stands in for a slow laptop, and a slow laptop has a
  60 Hz screen. 6.06 ms is the owner's 165 Hz screen at full speed, where the
  certification's bar (A4: ≥ 99 % in budget on S2) still holds: at 1× the 128
  board does 99.5 % of frames within 6.06 ms.
- **95 %** is the owner's own certification bar for a board under strain (A7).
  A4's 99 % is the full-speed bar; at 4× Chrome's throttle multiplies any other
  load on the PC, and identical windows here differed by up to 18 points.
- **p99.9, not "no frame over 33 ms"**: the certification judged freezes by the
  worst 1-in-1,000 frame (A4: 12.2 ms). One garbage collection in a 20 s window
  would fail a "never" rule; a hitch that recurs fails this one.
- **Drags** are what players feel most (T-033, certification B1/B2). The median
  drag is the bench's robust figure; 33.4 ms is two missed 60 Hz frames.

### Conditions, and Chrome's throttle

The PC was shared all day: other agents' engine benches, test suites and dev
servers in sibling worktrees, and the owner's art app open (about 23 % of the
GPU). A load log (every 20 s) records which windows overlapped what; overlapped
runs were stopped and re-run, or are marked below. Between about 23:05 and 23:20
the shared `node_modules` was partly deleted and reinstalled (a cleanup mistake);
runs in that window are marked suspect.

⚠️ **Chrome's CPU throttle does not deliver what it is asked on this PC.** Asked
for 4×, it delivered anywhere from 1.0× to 21.8× (timed with a fixed piece of
JavaScript at 1× and at the throttle, before and after each window), sometimes
changing inside one window. Such a window runs at 4–8 fps or at 120 fps for no
reason in the game (the engine tick slows with it; MatBoard's renders stay
normal). It explains the bimodal windows (Shop open 13.3 / 120.5 fps, hero sheet
8.5 / 48.7 fps, an all-on window of the 4× cost table at 23.7 fps) and the
wide noise of every 4× table this week. In the morning the 4× windows agreed
within ~10 fps; in the afternoon most were 25 % or more off and were re-measured.
`bench:draw` now checks every throttled window and measures it again when the
slowdown is off; `bench:profile` and `bench:drag` print it. **At 1× the numbers
are steady**, so P2 gates on an interleaved A/B at 1× first and confirms at 4×.

### Fresh numbers

**At 1×** (`0a304871`, three windows each, quiet apart from the art app):

| Board | On the mat | fps | Frame work p50 / p95 / p99 | ≤ 6.06 ms | ≤ 16.7 ms | Interval p99.9 |
|---|---|---|---|---|---|---|
| S2 realistic | 102 | 161.6 | 2.91 / 6.41 / 10.10 ms (windows 2.1–4.5 p50) | 93.8 % | 99.9 % | 18.2 ms |
| **cap128** | 130 | 164.9 | 2.31 / 4.70 / 5.70 ms | **99.5 %** | 100 % | 6.3 ms |
| camp128 | 155 | 164.7 | 2.51 / 5.01 / 7.61 ms | 98.0 % | 100 % | 12.1 ms |
| cap256 | 258 | 161.4 | 2.81 / 7.60 / 11.90 ms | 92.2 % | 99.6 % | 18.0 ms |
| S3 torture | 310 | 155.0 | 3.60 / 10.20 / 15.71 ms | 78.9 % | 99.4 % | 24.3 ms |

**At 4×, morning** (`b5c313a6`, three windows each, 10:20–10:40, the windows
agreeing within 65–76 fps on the S2-sized boards; the slowdown check did not
exist yet). The build does the same work per frame as the merged one (A/B
above), so this is the best 4× picture of the current game:

| Board | fps | Frame work p50 / p95 / p99 | ≤ 16.7 ms | Interval p99.9 | Long frames (n / worst) |
|---|---|---|---|---|---|
| S2 realistic | 73.5 | 15.71 / 33.81 / 47.70 ms | 54.5 % | 60.7 ms | 1 / 91 ms |
| **cap128** | 71.6 | 16.10 / 33.41 / 43.40 ms | **52.2 %** | **42.5 ms** | 0 |
| camp128 | 71.7 | 15.90 / 34.50 / 46.01 ms | 52.5 % | 54.6 ms | 0 |
| cap256 | 45.3 | 25.31 / 51.01 / 62.91 ms | 24.7 % | 78.8 ms | 3 / 60 ms |
| S3 torture | 24.0 | 49.81 / 89.21 / 144.10 ms | 3.6 % | 218.1 ms | 18 / 179 ms |

**At 4×, afternoon** (`0a304871`, only windows at a delivered 3.1–4.9×, on a
busier PC: the same boards read ~45 % more frame work at 1× then): S2 61.3 fps,
44.3 % within 16.7 ms; cap128 46.5 fps, 23.2 %; camp128 50.2 fps, 30.6 %;
cap256 27.6 fps, 4.0 %; S3 16.9 fps, 0.3 %.

**Against "smooth"**: the 128 board at 4× has 23–52 % of frames within 16.7 ms
(the line is 95 %) and a 1-in-1,000 frame of 42–67 ms (the line is 33.4 ms). Its
p95 frame is ~33 ms: the typical bad frame must roughly halve. Frame cost barely
grows from S2 (102) to the Starter Camp (155): **most of it does not scale with
the number of Tokens** (below). 256 doubles it.

**All scenes, morning** (`b5c313a6`, two windows each, `--compare` against the
2026-10-07 baseline): 1× S1 0.65 ms p50, S2 2.11 ms (98.9 % within 6.06), S3
3.55 ms (81.5 %), Bank 1.91, Shop 2.11, notifications 2.51, loot 3.55, hero sheet
2.46 ms; nothing over 16.7 ms in more than 0.7 % of frames. 4× S2 71.1 fps (53 %
within 16.7 ms), Bank 65.5 (48 %), notifications 48.7 (32 %), loot 28.9 (20 %),
S3 18.1 (1.4 %); Shop and hero sheet bimodal (off-throttle windows). The compare
flagged S3, Bank, Shop, notifications, loot and hero sheet at 4×: every 4×
number this week reads below the 2026-10-07 baseline (84 fps on S2), and the
throttle finding above is the likeliest reason; at 1× only S3's in-budget share
(81.5 % against 87.4 %) and the p99 of loot and hero sheet were flagged.

**The torture board (T-071)**: perf build at 1×, 78.9–81.5 % of frames within
6.06 ms (the certification read 83 % in the dev build, 87 % in the perf build);
at 4×, 0 % within 6.06 ms and 0.3–3.6 % within 16.7 ms.

**Engine** (`npm run bench -- --compare`, `0a304871`): exit 0, the same work as
the baseline in all ten scenarios (S8, S8L, S8F included); S2 tick 0.315 /
0.611 ms p50 / p99 (baseline 0.297 / 0.593), S3 0.792 / 1.638 ms.

**Drags on the 128 board** (`0a304871`, plain pass, 20 a kind, at 1×; run inside
the `node_modules` repair window, so suspect): 100 % but flag → mat 19 / 20 (a
hero over the flag, T-132); the median drag's longest frame 6–12 ms at pickup, 6
ms carrying, 12–18 ms at drop; Bank equip drops up to 55 ms. **At 4× not
measurable today**: per kind Chrome delivered 1.1× to 11.9×, with four other
test suites running.

### Where a hands-off frame goes (128 board, 4×, `bench:profile`)

Traced at a delivered 4.2× (`0a304871`; tracing slows the page, so shares, not
times): the main thread is busy the whole second. **Paint and compositing 39 %**
(Layerize 18 %, Paint 11 %, PrePaint 6 %, Commit 3 %, layer updates 1 %),
**script 22 %**, **style 18 %**, task overhead 13 %, layout 7 %. One style pass,
one paint and one full layerize **every frame**: on a hands-off mat something
changes every frame, and every change pays for the whole page's layers.

- **What changes every frame** (invalidation trace): running animations restyle
  ~540 elements a second (the worked Tokens' hit loops, ~280; the floor loot's
  idle bob; the charge floaters); hero sprites write ~290 inline styles a second
  (16 sprites: 8 on the mat, 8 in the hero bar, each on its own timer, 128 timer
  callbacks a second); the cycle rings rewrite their arc ~235 times a second.
- **Layers**: 73 composited layers; 30 exist only because they are drawn over
  another composited layer ("Overlap": Token art boxes, heroes, flags, name
  badges above the 7 worked Tokens' hit-loop animations), 5 are toasts with a
  backdrop blur inside the closed notification column, 4 are bobbing loot.
- **Script** (entry points, ms per second at 4×, traced): the tutorial beacon 38
  (two animation-frame loops, each a whole-document `querySelector` every
  frame), React's scheduler 37, the engine tick 35, hero sprite timers 22, the
  cycle-ring sweep 18, framer-motion 10, the particle canvas 7, the Perf HUD
  harness ~15 (in every run alike).
- **At 256** the same causes, larger: Layerize 6.9 ms a frame (128: 4.3), React
  54 ms/s (33), layout 98 ms/s (52).

**What each system costs at 1×** (`--switches --only=cap128`, `4129b17b`, the
merged game; noise 0.39 ms; all on 2.40 ms p50). Clean first half: **`bubbles`
1.20 ms (half the frame)**, `itemFlight` 0.50, `heroAnim` 0.49 ms, above the
noise; `speech` 0.39, `walkDraw` 0.39, `tooltips` 0.29, `alerts` 0.19,
`enemyAnim` and `rings` nothing. The second half (`notifications`, `bin`, `dock`,
`drawers`, `spriteFx`, `background`, `particles`, `spawnMotion`) ran over another
agent's engine bench, a minute at 100 % CPU and the `node_modules` repair, and
reads as negative savings: not usable; re-run it in P2-4's "before". The 4× table (`b5c313a6`) is unusable too: its
three all-on windows read 23.7, 55.8 and 80.2 fps (an off-throttle window), and
only `bubbles` stood clear (5.8 ms against 14.0–21.2 ms all on).

### Causes, ranked

Ranked by cost × how often a player meets it. Costs are on the 128 board;
"measured" is a switch-off or trace figure, "reasoned" is not yet measured.

| # | Cause | Cost now | Where | How often | Candidate fix | Look risk | Expected gain |
|---|---|---|---|---|---|---|---|
| 1 | **Token bubbles**, driven by the cycle ring's sweep: every worked Token rewrites its arc up to 400 times a cycle through the shared frame clock, so nearly every frame restyles, repaints and re-layerizes; the bubble rows add ~200 DOM nodes, the charge floaters' animations and half the layouts (14.3 → 6.7 a second with bubbles off, one traced pair) | 1.20 of 2.40 ms at 1× (measured); 4×: 5.8 ms against 14–21 ms all on (one window) | `TokenBubbles.jsx:26` (`RING_STEPS`), `:167-228` (the sweep), `RingBadge.jsx:54` (`paintRing`), `:124` (three blurred text shadows), `frameClock.js:31` | every frame while any hero works: all of play | stop the per-frame repaint: (a) a composited sweep (the arc turned by a transform animation, no main-thread paint); (b) all rings stepped together on one clock at whole-pixel steps | (a) none if pixel-identical (screenshot diff); (b) a slightly stepped sweep: owner | up to the switch's 1.2 ms at 1× (half the frame); at 4× the largest single gain |
| 2 | **Compositing over 73 layers**: every frame's paint pays a full layerize; 30 layers exist only by overlap with the worked Tokens' infinite hit-loop animations; 5 toasts keep a backdrop blur inside the closed (invisible) notification column | ~39 % of the 4× main thread is paint and compositing (traced); the split by source is not measured | `TokenHitArt.jsx:52` (`iterations: Infinity`), `Toast.jsx:58` (`backdrop-blur-md`), `PopOutSidebars.jsx:17` (panels stay mounted while closed), `tailwind.css:309-326` (loot bob) | every frame | layer diet: the closed column draws no blur or animation while shut; then a spike on the hit loops (not composited, or contained so nothing above them becomes a layer) | closed column: none; hit loops: pixel check | reasoned: the part of Layerize (18 %) and Commit the extra layers cost; measure layers and Layerize ms per slice |
| 3 | **Loot flights** (`itemFlight`): arcs and absorb slides on the mat, collection flights on a full-window canvas every 2.5 s (auto-collect), every floor sprite redrawn when any changes | 0.50 ms at 1× (measured); loot burst scene 28.9 fps at 4× | `SpriteLayerView.jsx:53` (`allSprites`), `:93` (`playLootArc`), `ParticleOverlay.jsx:86` (window-sized canvas), `:130` | every cycle drops loot; auto-collect every 2.5 s | memoise the floor sprites on their own data; a canvas only as big as the flights | none | ≤ 0.5 ms at 1×; most in loot bursts |
| 4 | **Hero sprite steps**: 16 sprites, each on its own `setTimeout`, so most frames carry one sprite's style write | 0.49 ms at 1× (measured); 128 timer tasks a second | `AnimatedHeroSprite.jsx:51-72`, `DockHeroFigure.jsx:275` (the bar's figures use it) | always (8 on the mat, 8 in the bar) | one shared clock stepping every sprite in the frame its step falls due (same frames, same phases) | none | ≤ 0.5 ms at 1× |
| 5 | **Tutorial beacon** (T-131): two animation-frame loops, each a whole-document `querySelector` every frame (the targets are missing on the bench boards), and a JS-driven `borderWidth` pulse when shown | ~4 % of the 4× main thread (38 ms/s, traced) | `TutorialAideOverlay.jsx:92-133`, `:103`, `:171` | every frame while the recruit-hero step is active: every new player, and every bench board | find the target on events, run the loop only while a target exists and moves | none | ~4 % at 4× (measured share) |
| 6 | **Engine tick and the React work it sets off**: 10 ticks a second, each with its synchronous listeners and a React commit | tick 2.1–2.8 / 9.9–14 ms p50 / p99 at 4×; tick 35 and React 37 ms/s traced | `GameLoop.js:34`, listeners in `useGameState.js:98`, `tokenEvents.js` | 10 frames a second | profile the tick's listeners and commits; coalesce per-tick commits | none | reasoned: the p95–p99 frames |
| 7 | **Dense stack order**: a spawn, a used-up tree, a hero starting work, the hover or a drop re-ranks every Token between; at the cap a spawner refills every freed place, so this churns | D3: 330–1,190 elements restyled per drop on S3 (measured); a ~90 ms task restyling ~350 elements at the same moment of two traced S2 + hero sheet windows (what restyled them is not identified yet; a re-rank is the likeliest) | `matLayers.js:39` (`TOKEN_SPAN`), `:73` (`matStackOrder`), `stackWriter.js`, `MatBoard.jsx:325-333` | spawns and depletions every few seconds at the cap; every drag | sparse ranks (moving one Token rewrites one) | none (same order) | drop and spawn spikes; also fixes a look fault at 256 (below) |
| 8 | **Picking up and dropping** (T-033): dnd-kit's context changes reach every drag-hook holder; re-ranks (#7); the Bank measuring its targets | 1×: median longest frame 6–18 ms (fine); 4×: not measurable today | `DndKit.jsx:483-513`, `Bubble.jsx:11`, `SpriteLayerView.jsx:82`, `MatHero.jsx:120` | every drag | after #7: fewer context changes per drag, a provider that wraps less | none | reasoned |
| 9 | **Notification column while shut**: each toast measures its layout (`layout="position"`) and glows by a JS box-shadow animation inside an invisible panel | notification burst scene 48.7 fps at 4× (S2 71) | `Toast.jsx:51`, `:111`, `ToastContainer.jsx` | every item notification (~1.3 a second with auto-collect) | no layout animation or glow while the panel is shut | none | reasoned; folds into #2's first slice |
| 10 | **The minimised desktop app keeps drawing** (T-117) | battery and GPU, no frame time | Tauri window events | whenever minimised | pause drawing on minimise | none | not a frame cost |

### P2: the slices, in order

One cause per slice. Every slice: before and after **back to back** as an
interleaved A/B (`bench:draw -- --ab=<the build before> --only=cap128,S2`) **at
1× (the gate: steady)** and **at 4× (confirmation, delivered slowdown checked)**;
`bench:profile -- --scene=cap128 --cpu=4` before and after for the mechanism
(the events, restyles, layers or script entries the slice targets);
`npm run bench -- --compare` exits 0 (same work); the full test suite; the smooth
check on `cap128` at 4× (three windows) at the end; and a line in this file. Stop
when the must is met, or when the next fix needs a design change (ask the owner,
batched).

| Slice | Cause | Files | Guard tests to write | Owner? |
|---|---|---|---|---|
| P2-1 | #1 cycle-ring sweep | `TokenBubbles.jsx`, `RingBadge.jsx`, `frameClock.js` | a running cycle writes nothing to the page per frame (or at most N steps a second, with every ring in the same frame); the ring shows the right fraction at a given time and restarts on `CYCLE_COMPLETE`; blocked rings freeze; `TokenBubbles`, `RingGlide` and `FrameClock` tests stay green | only for option (b) |
| P2-2 | #5 tutorial beacon (T-131) | `TutorialAideOverlay.jsx` | extend `TutorialBeaconRect.test.js`: no document query and no box read per frame while the target is missing or still; it still follows a moving target | no |
| P2-3 | #4 hero sprite clock | `AnimatedHeroSprite.jsx`, `AnimatedEnemySprite.jsx`, `frameClock.js` | `SpriteFrameSequence` and `SpriteFramesWithoutReact` stay green; 16 sprites make one scheduled callback per due frame, not 16 timers; the strike frame still meets the hit animation | no |
| P2-4 | #2 and #9: the shut notification column | `Toast.jsx`, `ToastContainer.jsx`, `PopOutSidebars.jsx` | while shut: no backdrop filter, no layout measuring, no glow animation; opening shows the same toasts as before; layer count in `bench:profile` | no |
| P2-5 | #2: hit-loop layers | `TokenHitArt.jsx` (a spike first, in its own worktree) | `HitAnimations` stays green; a pixel diff of a worked Token over its loop; the layer count drops | if pixels differ |
| P2-6 | #3 loot | `SpriteLayerView.jsx`, `ParticleOverlay.jsx` | one sprite's change redraws one sprite; flights still land where the item went (`MatFrameDrops` stays green) | no |
| P2-7 | #7 sparse stack order | `matLayers.js`, `stackWriter.js`, `MatBoard.jsx`, `FlagLayer.jsx` | for random boards of 10–300 Tokens and flags, the pairwise order equals today's rules; a moved Token rewrites only its own boxes; at 256 + 25 sites every Token keeps its own place (no clamp) | no |
| P2-8 | #6 tick and React per tick | engine listeners, `useGameState.js` | per-tick commit count on S2 (dev build); the engine bench's same-work gate | no |
| P2-9 | #8 drags | `DndKit.jsx` and its consumers | `DragRedraws*`, `DragCollisionReads`, `DragDropAftermath` stay green; context changes per pickup counted | no |
| P2-10 | #10 T-117 | `src-tauri`, one window listener | the minimise event stops the frame loop; restore resumes it | no |

**In parallel** (separate worktrees; files disjoint): P2-2, P2-4 and P2-10 can
each run beside any other slice. P2-1 and P2-3 share `frameClock.js`: one after
the other. P2-5 and P2-7 both touch the mat's stacking: one after the other.
⚠️ **Measuring is never parallel**: one bench at a time on this PC (a second
bench, a test suite or a build moves every number, and the 4× throttle with
them), and every slice's A/B serves the build before it from its own worktree
and port.

### P2-1 result: the cycle ring (2026-10-10)

**What changed** (`f737c422`): a running cycle ring is written only on the shared
step clock (`frameClock.onStep`: a timer, then one animation frame; ten steps a
second, every ring in the same frame). An engine progress event only moves the
ring's model, so a time-skip draws once, where its last progress put it. Blocked
rings freeze, `CYCLE_COMPLETE` restarts, and a ring that remounts mid-cycle
(after a drag) is drawn at once. The inspection's Time and XP rings read the mat
ring's cycle and stepped with it; they used to jump every 300 ms on
the engine's progress while the mat ring swept. The look is the same ring: a still
of the same Token mid-cycle differs in 3 of 2,025 pixels (the arc's end, 0.511
against 0.512); the motion is ten steps a second (a 12 s cycle moves under a pixel
a step at play size, a 3 s cycle about 3 px).

The cycle rings, their shared cycle map and their guard test are gone. The work
bars took their place on the same step clock (`workBar.js`; guards
`WorkBarSteps.test.js`, `FrameClock.test.js`).

**Measured** (`bench:draw --only=cap128 --ab`, the build before served from its own
worktree, A,B,B,A twice, quiet PC; before → after):

| | fps | Frame work p50 / p95 / p99 | ≤ 6.06 ms | ≤ 16.7 ms | Interval p99.9 |
|---|---|---|---|---|---|
| 1× | 164.9 → 165.0 | 2.65 / 5.11 / 6.31 → 2.35 / 4.95 / 6.21 ms | 98.7 → 98.7 % | 100 → 100 % | 6.3 → 6.3 ms |
| 4× (all 8 windows at a delivered 4.07–4.89×) | 55.3 → 68.0 | 21.30 / 42.6 / 53.3 → 16.15 / 39.0 / 50.1 ms | 0.2 → 14.0 % | **35.3 → 51.8 %** | 54.6 → 51.6 ms |

A second sample of the same after-build (the B side of a later A/B): 1× 2.21 ms,
4× 15.66 ms, 53.1 % within 16.7 ms. S2 at 1× (A,B,B,A): 2.26 → 2.11 ms (noise-sized).
The Perf HUD on the dev build (cap128, 1×, A,B,B,A): 2.61 → 2.31 ms, 97.9 → 98.3 %
within 6.06 ms. **The mechanism** (`bench:profile --scene=cap128 --cpu=4`, one traced
window each): the frame clock's 18.8 ms a second at 41.5 calls (every frame) became
6.5 ms at 10.2 steps plus a 1.0 ms timer; Paint events 597 → 401 a second; the main
thread's cost a frame 24.0 → 17.6 ms.

**Not done by it: the bubbles still cost about 1 ms at 1×.** The cost table
(`--switches --only=cap128`, 1×) read `bubbles` saving 1.01 ms of 2.41 before (noise
0.11) and 0.99 ms of 2.30 after (noise 0.21). Cause #1 put the bubbles' cost on the
sweep; at 1× the sweep was ~0.3 ms of it. The rest is the bubbles being there on every
frame something else changes (hero sprites, hit loops: P2-3, P2-5): with them off
(after-build, traced at 4×) a frame's Layerize is 2.8 ms against 3.6, Paint 0.9 against
1.8 ms, and layouts 5.5 against 11.7 a second (each worked ring's number changes once
a second). Making each ring a relayout boundary (`contain: size layout`) halved the
dirty objects per layout and cut traced layout time by a third, but an A/B (A,B,B,A
twice, 1× and 4×) showed no change (1× 2.31 against 2.21 ms, 4× 15.2 against 15.7 ms),
so it was dropped. Against "smooth" the 128 board at 4× is now at ~52 % of frames
within 16.7 ms (the line is 95 %).

### P2-2 result: the tutorial beacon (2026-10-10)

**What changed**: a beacon looks its target up and reads its box once a step
(`frameClock.onStep`, ten a second) and on a window resize or scroll, never every
frame. When a step finds the target moved it follows it every frame until it has
stood still for 10 frames, then drops back to steps; a target that goes takes the
beacon with it at the next step, and one that comes back brings it back. A fresh
resolver function each render no longer restarts the beacon. Guards:
`TutorialBeaconRect.test.js` (each per-frame guard fails against the old loop and
against a neutered step clock; following, settling and going were each neutered
and caught).

**Measured** (`bench:draw --ab --only=S2,cap128,hall`, the build before served by
Vite preview from its own folder, A,B,B,A; before → after): see the cost-log line.
**The mechanism** (`bench:profile --scene=cap128 --cpu=4`): the beacons' frame
loop, 43.6 ms/s at 78.7 calls (4.4 % of a 993 ms/s main thread), is gone; the step
clock's `runStep` went 7.1 → 14.5 ms/s, so the two beacons' lookups cost ~7 ms/s
there (~0.35 ms a step at 4×: two whole-page attribute queries that find nothing).
The after-trace shared the machine with another agent's engine bench for part of
its window (delivered 4.07× → 4.59×); an earlier after-trace read the same
`runStep` (14.5 ms/s) at a delivered 2.38×.

**Not done by it**: on every board but the Guild Hall the standing beacons' targets
are missing, so the remaining cost is those two queries ten times a second. Giving
the roster node and the upgrade button an id (an O(1) lookup), or mounting the
standing beacons only while the Guild Hall is open, would take it to nothing; both
touch files outside this slice. The `borderWidth` pulse (`:171` in cause #5) is
unchanged: it runs only while a beacon shows.
### P2-4 result: the shut notification column (2026-10-10)

**What changed**: while the Notifications tab is shut, its toast list is not mounted at
all; it mounts when the panel opens and is put away once the panel has faded out
(`PANEL_FADE_MS`, 150 ms). The tab's count follows the queue on its own, as before. The
list seeds itself from the queue and its `AnimatePresence` has `initial={false}`, so
opening shows the waiting toasts already in place (as the always-mounted list did), and a
toast arriving while open still slides in. The Collapse choice lives in the sidebar, so it
survives a close. Nothing in `Toast.jsx` changed. The open column is pixel-identical: the
same five toasts on the quiet board, hovered open, before and after builds, 0 of 89,280
pixels differ. Guards: `ShutNotificationColumn.test.js` (no toast, blur or animation class
while shut; no `getBoundingClientRect` when toasts arrive or update while shut; the count
follows; opening shows exactly the queue; waiting toasts in place, an arrival slides in;
the list outlives the fade and is put away after it; Collapse survives a close), each
failing when its part is neutered.

**Measured** (`bench:draw --only=cap128,notify --ab --repeats=2`, the build before
served from a snapshot of it; A,B,B,A twice; before → after):

| | fps | Frame work p50 / p99 | ≤ 6.06 ms | ≤ 16.7 ms |
|---|---|---|---|---|
| cap128 1× | 164.9 → 165.0 | 2.46 / 6.26 → 2.06 / 5.16 ms | 98.9 → 99.7 % | 100 → 100 % |
| cap128 4× | 73.2 → 88.8 | 15.36 / 46.1 → 11.86 / 37.9 ms | 13.5 → 19.3 % | **54.7 → 67.8 %** |
| notify 1× | 163.8 → 164.9 | 2.30 / 10.56 → 1.86 / 4.86 ms | 94.3 → 99.7 % | 99.9 → 100 % |
| notify 4× | 67.8 → 94.8 | 14.41 / 73.9 → 11.46 / 37.3 ms | 15.2 → 23.2 % | 57.1 → 73.0 % |

Every 4× window was delivered at 3.87–4.86× (one window was rejected at 2.93× and measured
again). Another agent's profile and A/B ran beside the first minute of the cap128 1× pass
(its first A window, the slowest A, 2.51 ms). **The mechanism** (`bench:profile
--scene=cap128 --cpu=4`, one traced window each, the after window on a quiet PC): composited
layers 62 → 53, the 6 `BackdropFilter` layers (the shut column's toasts) gone; Layerize
4.2 → 2.9 ms a frame; framer-motion's frame batches (~18 ms/s, the toasts' layout and glow
work) gone from the script entries; 109 fewer DOM nodes; the main thread's cost a frame
21.1 → 17.3 ms. The notify board's layer count read 83 → 77; its traced windows showed no
`BackdropFilter` reason either side (its burst toasts were counted under unnamed reasons).

**The cost table after** (`--switches --only=cap128`, 1×, the after build; noise 0.79 ms,
too wide to read the small rows): `bubbles` 0.80 ms (above noise), `notifications`
−0.01 ms: the shut column now costs nothing measurable. The second half of the 2026-10-09
table (`notifications` … `spawnMotion`) all read within the noise here too.

### P2-5 result: hit-loop layers (2026-10-13)

**What changed** (`04cf1307`): `will-change: contents` on the element that carries a live hit
loop, so Chrome runs the loop's transform animation on the main thread instead of promoting it
(and everything drawn over it) to a composited layer. One line; a jsdom guard
(`HitLoopLayers.test.js`) keeps the property where the loop is live and nowhere else.

**Measured** (`bench:profile --scene=cap128 --cpu=4`, 2026-10-13, the machine under the day's
load): composited layers **56 → 45** (49 → 39 drawing content) on `main` before and after the
merge, like for like; the branch alone, on the older `main` it was cut from, showed 34. Paint
`Layerize` and `UpdateLayer` time moved with the count. The pixel diff over a worked Token's loop
was not taken: the loop's keyframes are untouched and the change is in which thread animates
them, so the next eye-check batch includes a glance at a worked Token.

### P2-8 result: the engine tick and the React work it sets off (2026-10-13)

**Measured first** (new tool, `node bench/tick-commits.mjs`: S2 in the dev build, 600 ticks the
tool drives itself with a seeded `Math.random` and a 100 ms-a-tick clock inside each tick, so
every run does the same engine work, fingerprinted; a window as long with no ticks for what
commits on its own). Cause #6 guessed "each tick, a React commit". In fact a tick reaches React
as **one commit at most**: every store read (`useGameState`, `useTokenState`) runs in a
microtask and React renders them together. 48 % of ticks commit nothing. The tick's own listeners
are cheap (UI listeners 0.07 ms, the stores' selectors 0.06 ms a tick, dev build); the cost is
what React draws and the commits UI timers add after a change. Before, ranked by renders a tick:
a Token's art, sprite and name redrawing with its bubbles on every charge (5 of the 8 renders of
a Token's redraw); every flag redrawing when one hero's status changes (`projectFlags` rebuilds
all eight objects); a count bubble's flash turned on from an effect (a commit of its own on every
charge, quest or spawner change); the cycle bubble redrawing with its Token; and, with no tick at
all, the speech layer's 500 ms look at a stuck hero (2 commits a second, unchanged text).

**What changed** (no engine file):
1. **The stores share what did not change** (`src/ui/hooks/structuralShare.js`, used by
   `useGameState` and `useTokenState`): a fresh read is handed to React with every part equal to
   the last value's taken from the last value, records paired by `id` / `heroId` /
   `instanceId` when a list shifts. One changed flag is one new object; the other seven flags'
   memoised components skip.
2. **A Token's art, name and cycle bubble keep their element** (`MatToken.jsx`,
   `TokenBadges.jsx`, `TokenBubbles.jsx`): a charge, alert or hero change redraws the Token and its
   bubbles, not its hit loop, sprite and layers; the -1 floater and the name are memoised.
3. **A count bubble's flash comes up in the render that sees the change** (`useChangeFlash`):
   one commit instead of two. In the page the bubble appears a frame earlier (median 4 ms after
   the tick against 10 ms) and still glides 50 ms after it appears (53 against 51 ms median).
4. **The speech layer's look draws only when what is said changes** (`HeroBubbleLayer.jsx`): a
   lapsed moment, a wait run out or a changed block still redraws at the next look.

**Measured** (`tick-commits --a=<before> --b=<after>`, A,B,B,A, the same engine work in every run;
dev build, so the milliseconds are the development build's and indicative only):

| Per tick, while playing | S2 before → after | cap128 before → after |
|---|---|---|
| Commits (all commits ÷ ticks) | 0.79 → 0.57 | 0.74 → 0.49 |
| Component renders | 6.35 → 3.89 | 4.51 → 2.49 |
| React scheduler (render, commit, effects; dev) | 1.38 → 1.12 ms | 0.98 → 0.70 ms |
| Ticks followed by 2 or more commits | 16 % → 13 % | 15 % → 11 % |
| With no tick at all: commits a second | 2.0 → 0 | 2.0 → 0 |

On cap128 the work check first flagged one run of the BEFORE side alone: a toast trimmed inside a
tick (`notification_dismissed`, 6 against 5), which depends on when wall-clock dismiss timers
fired; the tool now leaves notifications out of the work, and a second cap128 A/B (300 ticks)
read the same work in every run, with 7.18 → 4.34 renders and 0.82 → 0.60 commits a tick.
Net of the no-tick background, commits a tick went 0.59 → 0.57 (S2): the tick itself already
committed once; what went is the extra commits around it and the redrawing inside each. The tick's
own time did not move (0.57 → 0.54 ms, dev). **In the game** (a scratch check, deterministic S2 on
both builds, the mat's DOM read 40, 160 and 450 ms after every 10th tick: Tokens with their place,
stack order, outline, alert, bubbles and ring numbers, heroes, flags, speech, floaters): 117–118 of
119 and 44 of 44 snapshots identical; the rest were a bubble's flash or glide caught at its edge,
which two runs of the same build also differ by. Screenshots of the two builds match but for the
heroes' animation frames. Guards: `src/tests/TickRedraws.test.js` (each part neutered and caught);
`DragRedraws.test.js` now counts a Token's redraw by its bubbles, since its art no longer redraws
with it.

**Not done by it** (files outside this slice): the mat's own re-render (`MatBoard`, ~4 ms of
render in the dev build each time, 0.05 a tick: P2-7's stack order work); flags whose stack rank
changes (P2-7); the floor loot's redraws (`SpriteLayerView`, P2-6); the eight hero-bar figures
redrawing their sprites on every HP change (`DockHeroFigure.jsx`, which P2-3 changes). The flash's
glide (50 ms) and hide (2 s) and the floater's removal (3 s) still commit on their own: moving them
onto the tick would shift when a bubble hides by up to 100 ms, a look change, so not taken.
**Not measured yet**: the perf-build frame cost (`bench:draw --ab`, `bench:profile` for React's
scheduler ms a second, 37 at 4× in P1) waits for a bench window.

### P2-9 result: drags (2026-10-14)

**Measured first** (new tool, `node bench/drag-commits.mjs`: cap128 in the dev build, the board
built and settled with `tick-commits`' seeded engine and the game loop then stopped, so only
the drags commit; the drag bench's own kinds and pickers, seeded, driven with real input; each
drag split into pickup, carry and drop, every commit's renders, fibers touched and context
changes counted; bench/README.md). What a drag costs React, ranked:
1. **dnd-kit's own state.** A pickup is 5–8 commits (the drag starts; the carried node and its
   container are measured; the overlay and the drop targets are measured; the first target is
   found; the measuring settles), a drop 2 plus what the drop changes, and every pointer move one.
   Each commit hands out a new public context and a new transform, and three of a pickup's (two
   of a drop's, and each change of target) a new internal one, which every holder of a dnd-kit
   drag or drop hook reads. On the plain mat that was 29 holders a change: 8 heroes, 8 flags and 8
   hero-bar figures, the mat, the three recall targets (the bar, the hero panel, the work rules)
   and the Tokens' shared source; with the Shop open its rows too, with the Bank open its tiles,
   tabs and slots (about 70).
2. **The ghost** read dnd-kit's public context for one Guild Hall check, so it and its art redrew
   in every one of those commits: 5 of the ~19 renders of every pointer move.
3. **The mat's second render at a Token pickup.** `MatBoard` clears the hover in an effect after
   the drag starts, so the pickup's second commit redraws the mat again and re-ranks it: every
   flag and hero redraws for its new z. The largest single commit of a Token pickup (89 renders,
   ~400 fibers, ~17 ms in the dev build, ~60 % of the pickup's React time). In `MatBoard.jsx`,
   which P2-7 holds: not touched (below).
4. **The source in the hand** redrew on every pointer move (it reads dnd-kit's transform).
5. **After a drop**, every hero in the bar (and every tab beside the Bank) set state twice to
   wait out the reorder animation: two commits, 8 renders each, after every drop of any kind.
6. **The mat's drop target** (`Board`) redrew the error boundary and profiler around the mat at
   each internal change (the mat itself is memoised and was not redrawn).

**What changed**:
1. **One shared drag source** (`DndKit.jsx`): `useEntityDrag` holds no dnd-kit hook. Every source
   presses one draggable the provider holds (`ENTITY_DRAG_ID`), as the mat's Tokens press
   `MatTokenGrab`'s: a press names the source and points the draggable at the source's own
   element; dnd-kit's drag data is the pressed source's payload as last drawn; the source hears
   only whether it is itself in the hand, in the same commits as before. Its attributes are
   dnd-kit's (role, Tab stop, the hidden instructions, `aria-pressed` while held), a press inside
   another source still picks up the inner one, a press dnd-kit refuses (a second finger,
   another button, a press mid-drag) leaves the drag alone, and a missed drop springs back to the
   source as before. Same API: no drag source's code changed for it. Heroes, flags and Shop rows
   stop being dnd-kit readers; hero-bar figures, Bank tiles, tabs and slots still read it
   through their drop hooks.
2. **The ghost** reads dnd-kit's `over` only for a Guild Hall (`DragGhost.jsx`).
3. **The hero bar and the hero column** (`useDragSettleHover.js`): only a hovered figure waits
   after a drop; one hovered later in the window waits for what is left of it.
4. **The mat's drop target** keeps the mat's drawing as one element (`Board.jsx`).

Guards: `src/tests/DragSharedSource.test.js` (each guard failed on the old code; each parity test
caught its part neutered: the nested press, a refused press, the held flag, the payload as last
drawn, both settle cases; the Guild Hall ghost keeps its dimming). `MatPressTarget` names a started drag by its source (`dragSourceId`), and
`MatTokenNotTabStop` mounts its source inside the drag provider. `DragRedraws*`,
`DragCollisionReads`, `DragDropAftermath` unchanged and green.

**Measured** (`drag-commits --a=<main 3919da18> --b=<this branch>`, A,B,B,A, 12 drags of each
kind a run, the same drags in every run; per drag, carry per move; "woken" counts components
redrawn while their parent was not, so by a context or their own state; dev build, so the
milliseconds are the development build's and indicative only):

| Drag | Phase | Commits | Component renders | Fibers touched | Woken (a context or own state) | React ms (dev) |
|---|---|---|---|---|---|---|
| Token → mat | pickup | 7.2 → 7.3 | 250 → 200 (−20 %) | 1,242 → 1,155 | 61 → 42 | 22.5 → 20.6 |
| | a carry move | 1.0 → 1.0 | 18.5 → 13.5 (−27 %) | 99 → 88 | 4.0 → 3.0 | 1.1 → 1.0 |
| | drop | 10.0 → 7.7 | 156 → 120 (−23 %) | 1,429 → 1,230 | 51 → 34 | 15.1 → 14.4 |
| flag → mat | pickup | 8.4 → 8.3 | 220 → 163 (−26 %) | 1,288 → 990 | 61 → 38 | 24.5 → 20.6 |
| | a carry move | 1.0 → 1.0 | 18.2 → 13.2 (−27 %) | 102 → 91 | 3.0 → 2.0 | 1.3 → 1.1 |
| | drop | 8.7 → 6.4 | 153 → 117 (−24 %) | 1,206 → 1,012 | 50 → 33 | 17.3 → 16.2 |
| hero bar → mat | pickup | 4.4 → 4.3 | 143 → 104 (−27 %) | 717 → 582 | 57 → 34 | 15.9 → 13.0 |
| | a carry move | 1.2 → 1.2 | 22.9 → 17.8 (−22 %) | 155 → 121 | 5.8 → 2.8 | 2.1 → 1.8 |
| | drop | 7.2 → 5.5 | 132 → 104 (−21 %) | 1,056 → 903 | 42 → 28 | 17.0 → 15.9 |
| Shop row → mat | pickup | 7.3 → 7.3 | 236 → 147 (−38 %) | 1,187 → 794 | 102 → 41 | 20.1 → 14.5 |
| | a carry move | 1.0 → 1.0 | 18.6 → 14.1 (−24 %) | 122 → 91 | 4.0 → 2.1 | 1.4 → 1.1 |
| | drop | 9.2 → 7.0 | 249 → 194 (−22 %) | 1,516 → 1,244 | 71 → 35 | 24.4 → 22.8 |
| Bank item → hero | pickup | 5.4 → 5.2 | 284 → 226 (−20 %) | 1,270 → 1,030 | 101 → 70 | 24.6 → 22.7 |
| | a carry move | 1.7 → 1.7 | 42.9 → 31.5 (−27 %) | 255 → 164 | 14.4 → 7.3 | 2.7 → 2.1 |
| | drop | 9.7 → 5.5 | 437 → 392 (−10 %) | 1,923 → 1,588 | 53 → 25 | 32.4 → 31.3 |

Every run made the same 60 drags (the picks fingerprinted alike) and the same ones landed as
intended: all of each kind but two hero-bar drags, the same two on both builds (a press on one
hero's figure never started a drag on the stopped board; the drag bench's window run will say
whether it does in play). The two runs of each build agree to the drag. Read with: the drop's
two to four fewer commits are the hero bar's (and column's) settle; a Token pickup keeps its
React time mostly in `MatBoard`'s second render (cause 3). The tree holds ~3,180 fibers. A
check in the running game (this branch's dev build, cap128, synthetic pointer drags of a Token,
a hero from the bar and that hero's flag): in the hand only the carried source looked held and
was `aria-pressed`, the ghost was drawn, every drop landed where it was let go, no console
error.

**Context changes**: the providers' own changes per pickup did not go down and cannot here: they
are dnd-kit's (internal 3, public and transform 5–8, one per dnd-kit commit) and ours (the active
drag, its surface and the pointer, one each, all needed). What went down is how many components
each change reaches (above). Cutting dnd-kit's own commits means forking its `DndContext`.

**Not done by it**:
- **`MatBoard`'s hover clear** (cause 3), the biggest remaining pickup cost. Clearing the hover in
  the render that sees the drag start, not in an effect after it, would fold the second mat render
  into the first. `MatBoard.jsx` is P2-7's; for it or right after it.
- **The equip drop opens the hero sheet inside the drop's commit** (Bank open: the whole screen
  redraws and the sheet mounts, ~240 renders and 50 mounts, ~38 ms in the dev build, the
  heaviest drop of any kind). Opening it in a transition, after the drop's frame, as D3 did for
  the Shop list and the toasts, would move that out of the drop; it opens a frame later. Not taken:
  an owner or director call.
- Flags still redraw their shell at a drag's start and end (`FlagLayer.jsx` reads the active drag
  per flag; P2-7's file).

**Not measured yet**: frame times. `npm run bench:drag -- --board=cap128` (plain and `--cpu=4`)
before and after waits for a bench window.
### P2-7 result: sparse stack order (2026-10-14)

**Measured first** (new tool, `node bench/stack-writes.mjs`, bench/README.md: cap128 and cap256 in
the dev build; 300 ticks driven with the same deterministic engine as `tick-commits.mjs`, then 60
hovers by real mouse moves onto Tokens spread over the mat, then 30 Tokens moved through
`Placement.moveTokenTo` to the point mirrored top to bottom; a MutationObserver counts every
Token, badge, flag and hero box whose z-index changes). On `main` (`3919da18`), cap128 (130 Tokens
and 8 flags): a hover rewrote 31 boxes on average and up to 276 (every Token in front of the
hovered one moved down a rank, and back up when the hover left); a move rewrote 122 on average
and up to 252 and redrew 3 flags; a tick at the cap rewrote nothing most of the time, but up to
274 boxes when a spawn or a used-up Token near the back re-ranked everything in front of it. cap256
(258 and 8): the clamp, 266 boxes on 217 z values with 50 sharing one; a move rewrote 235 boxes on
average and up to 412.

**What changed**: each Token and flag holds a place in a range of 2^24 (`stackPlaces.js`), which
the mat keeps from one render to the next (`createMatStack` in `matLayers.js`, held by
`MatBoard`). The order is the same rule as before, three bands back to front; only the numbers are
new. On a change every place whose order still holds is kept (the most that can be, and among
equals the entries that did not themselves move, so the Token that moved takes the new place, not
the neighbour it passed), and the moved, new or hovered one takes a free place between its new
neighbours. Places start spread evenly; when two neighbours have no free place between them, a
window around the spot is spread out again, just wide enough to leave room (never in measured play:
0 in 100,000 random changes on 280 Tokens). There is no clamp. The mat's other layers (waiting and
walking heroes, rings, loot, callouts, speech bubbles, the disallow edge) moved above the range, in
the same order; the board's scaled box keeps all of it inside the mat. The stack writer remembers
what it wrote. `sameStackOrder` is gone: the stack hands back the same answer while nothing moved,
and keeps the Tokens' or the flags' map while none of its own z changed.

**Measured** (`stack-writes --a=<main> --b=<branch> --trace`, A,B,B,A for each board, run twice, the
second time on the committed code; every count was the same in all runs of a side, and every run
did the same work: the ticks' 1,395 / 1,933 engine events with the same fingerprint, every moved
Token landing in the same place):

| | cap128 before → after | cap256 before → after |
|---|---|---|
| Boxes rewritten per hover (mean / most) | 31.3 / 276 → 4.0 / 5 | 19.2 / 412 → 3.9 / 5 |
| per move | 122.4 / 252 → 2.0 / 3 | 235.3 / 412 → 2.0 / 2 |
| per tick | 3.22 / 274 → 0.03 / 3 | 3.90 / 359 → 0.39 / 3 |
| Flags redrawn per move | 3.03 → 0 | 2.75 → 0 |
| Flags / heroes redrawn per hover | 0.97 / 0.95 → 0.17 / 0.20 | 0.37 / 0.18 → 0.43 / 0.08 |
| Component renders per move | 33.0 → 17.0 | 30.3 → 16.4 |
| Component renders per tick | 3.38 → 2.70 | 6.15 → 5.74 |
| Tokens and flags on distinct z | 138 of 138 → 138 of 138 | 266 on 217 (50 tied) → 266 of 266 |

Four boxes per hover are the Token the hover left going back (its art and badges) and the new one
rising (its two); five when a worked Token's hero rises with it. Two per move are the moved Token's
boxes (three with its hero). The flags redrawn per hover on cap256 rise a little (0.37 → 0.43): likely
because a flag's cloth in the bottom rows now takes the pointer where it is drawn in front of a
Token, as it does everywhere else, which flips the flags' pointer setting (reasoned, not traced).
**Elements Chrome restyled** (`--trace`, net of a quiet window as long; noisy): cap128 per hover
90 → 64, per move 646 → 575; most of what is left is the hovered Token's hop and the moved Token's
220 ms slide (a drop has no slide), which this slice does not touch. On cap256 the difference was
inside the noise (per hover 97–122 before, 128–133 after; per move 758–863 → 720–730). **The order's
own cost** (node, 2,000 calls each, a few runs, before → after): nothing moved 26–34 → 20–33 µs
(130 Tokens), 54–60 → 43–50 µs (258); a hover 26–34 → 33–36 µs, 54–60 → 69–88 µs. A hover now costs
the order up to ~30 µs more at 1× on the 256 board, against the 15–27 box rewrites and their flag
and hero redraws it saves.

**In the game** (dev build, `?stress=cap256`): 257 Tokens and 8 flags on 265 distinct z values; a hover
on a Token in the bottom rows rewrote that Token's two boxes only. Screenshots of the same
deterministic cap256 board on both builds, cropped where a flag in the bottom rows overlaps a rock
standing lower on the mat: before, the flag and the rock shared z 634 and the flag, later in the page,
was drawn over the rock; after, the rock is in front. On the 128 board nothing on screen changes (no
ties there before). Reasoned: in the formerly tied rows the badges and bubbles of a Token further back
no longer draw over the art of a Token in front.

**Guards**: `SparseStackOrder.test.js`: the order is the rule, every pair, on 60 random boards of 10
to 300 Tokens and up to 8 flags through 40 changes each (ties on purpose); a moved, hovered, worked,
spawned Token or a moved flag changes only its own z (30 boards × 60 changes, no spreading); passing
one neighbour either way moves the Token that moved; 5,000 changes on a 290-Token board, under one z
change each; 256 Tokens + 25 sites + the Hall + 3 quests + 8 flags all on their own z, worked above
everything at rest, hovered on top, a flag never over a Token lower on the mat; a range of 1,024
places with arrivals at one spot keeps the order and spreads 6–14 of 30; two tied Tokens swapping in
the list (the full search) still move only the Token that moved; the writer writes two boxes for one
moved Token and nothing for an unchanged order. Neutered and caught: places given afresh on every
change (11 tests fail, the `DragRedraws` hover, pickup and drop among them), a clamp (11), no notion of
which entry moved (2), no widening (1), a writer that always writes (1). **Rewritten for the design
change**: in `MatLayering.test.js` the dense-rank tests (first z exactly 10, flags exactly 3 above,
`tokenZ(1e6)`, "under the cap every z is exactly what it was") and the clamp test (now "a hero
starting work moves only the Token it works"); in `MatMemo.test.js` `sameStackOrder` (now the kept
stack's identity); in `DragRedraws.test.js` "every Token after it changes rank" (now "keeps its z").

**Worst case**, simulated: a conveyor (every new Token lower on the mat than all others while the
oldest leaves) runs out of room at the front about every 24 arrivals; on 280 Tokens it rewrites 13
boxes per change on average (dense ranks: about 280). Nothing in the game moves like that.

**Not done by it**: the mat's own re-render count (`MatBoard`, which P2-8 listed under P2-7) is
unchanged: MatBoard renders when the mat's Tokens, heroes or flags change, and the stack order is a
few tens of microseconds of that render. **Not measured yet**: the perf-build frame cost
(`bench:draw --ab=<main> --only=cap128,cap256` and `bench:drag --board=cap128`) waits for a bench
window.

### T-033 result: pickup and drop hitches (2026-10-20)

**Measured first** (perf build, cap128, 1×, headless Chrome 1600 × 1000 with real input and a
Chrome trace per drag; a scratch harness on the drag bench's own kit, not the bench; the PC shared
with other agents, so milliseconds are indicative and element counts are what does not move). On
`main` (`450d838b`) every pickup and every drop had one style pass of **~2,240 elements** (2,600
with the Bank open): the whole page. The cause was a rule added with the item stubs (2026-10-19):
`body.gi-dnd-active [data-item-stubs] *`, which lets the pointer through the stubs and banners while
something is carried. Its own element is matched by `*` alone, so when `<body>`'s drag class
changes the browser has nothing to look for and restyles every element: ~20 ms a toggle in the perf
build (`classList.toggle` + a forced layout in the desktop app's browser pane, median of 9: 21–22
ms with the rule, 0.0 without it, 0.1–1.6 ms for rules that name their elements), twice a drag. A
Long Animation Frame read of the drops (headless) showed it as 33–43 ms of forced style and layout
inside dnd-kit's `pointerup` handler.

**What changed**:
1. The rule names what it styles: the two boxes, and their parts that take the pointer back
   (`pointer-events-auto`); everything inside those inherits (`af534dd5`). The same pointer
   behaviour: in the perf build, of the stub column's 13 elements 10 take the pointer at rest and
   none mid-drag, as before. Guard: `DragClassRestyle.test.js` (no rule keyed on the drag class may
   end in `*`, `*:not(…)` or a pseudo-element on `*`).
2. `MatBoard` clears the hover in the render that sees the drag start, not in an effect after it:
   a pickup from the mat is one commit of the mat, not two (P2-9's cause 3; `4715e400`). Guard:
   `MatPickupOneCommit.test.js`.
3. An equip by drop opens the hero sheet in a transition, after the drop's frame (T-186,
   `aa98326f`). Guard: `EquipDropSheetAfterDrop.test.js`.

**Measured** (the same harness, A,B,B,A, 10 drags of each kind a run, 20 a side; medians of each
drag's value; before → after):

| Drag | Phase | Longest main-thread task, ms | Largest style pass, elements | Longest frame, ms | Drags with a frame over 16.7 ms |
|---|---|---|---|---|---|
| Token → mat | pickup | 21.3 → 12.4 | 2,233 → 295 | 18.2 → 18.2 | 20/20 → 13/19 |
| | drop | 31.6 → 24.3 | 2,245 → 314 | 30.3 → 30.2 | 20/20 → 13/19 |
| flag → mat | pickup | 27.6 → 13.2 | 2,244 → 322 | 36.4 → 12.2 | 20/20 → 7/20 |
| | drop | 29.7 → 19.1 | 2,238 → 305 | 48.5 → 24.1 | 20/20 → 13/20 |
| hero bar → mat | pickup | 21.5 → 7.6 | 2,260 → 305 | 18.2 → 6.3 | 20/20 → 4/20 |
| | drop | 25.8 → 12.9 | 2,268 → 307 | 24.3 → 12.2 | 20/20 → 4/20 |
| Bank item → hero | pickup | 36.1 → 11.1 | 2,614 → 345 | 36.3 → 12.2 | 20/20 → 3/20 |
| | drop | 45.1 → 10.8 | 2,619 → 347 | 48.4 → 18.2 | 20/20 → 10/20 |

The second B run read slower than the first throughout (its Token frames 30 ms against 12 ms in the
first B run, with the same element counts): load from other agents; the task and element columns
agree between the two B runs. The equip drop's sheet now appears a median 28 ms after the release,
three 165 Hz frames after the drop's own frame; before, 43 ms, in the drop's frame or the next (8
drops a side, every one equipped and its sheet open).

**What remains**, from CPU-profiled traces of the after-build: a pickup's longest task is React's
pickup render and commit (~9 ms at 1× in this harness: dnd-kit's context changes walking the tree,
the drop targets measured at the start); a drop's is dnd-kit's `pointerup` (~10–20 ms: the drop's
React commit, then dnd-kit's drop animation reading the ghost's computed style and both boxes,
which forces the ~300-element style pass of the drop into the handler). Neither has a cause on the
scale of the one fixed; the next steps would be a dnd-kit fork (fewer context changes per drag) or
skipping the drop animation's measuring on a drop that lands (it measures before it is told the
ghost should simply vanish).

**Confirm in a bench window**: `npm run bench:drag -- --board=cap128 --no-overlays` on this branch
and on `main` back to back (pickup and drop columns), and the same at `--cpu=4`; and
`npm run bench -- --compare` (the same work: nothing here touches the engine).

### Animation batch result: T-137, T-154, T-155 (2026-10-21)

**What it is.** The owner's animation picks, built on four shared pieces (`src/ui/components/board/fx/`):
held poses in whole art pixels with `steps(1, end)` timing (`pixelSteps.js`), a random source for the eye
that never draws `Math.random` (`fxRandom.js`), copies of a sprite made from generated pictures
(`spriteCopy.js`; tints and dithers from `scripts/spriteFx.mjs`), and two hosts: effects on a Token's own art
inside its hit wrapper (`tokenFx.js`), effects standing on the mat in one layer over the Tokens (`matFx.js`,
`MatFxLayer`). Every effect makes its elements when it starts and removes them when it ends; nothing is drawn
or ticking at rest, and no effect renders React (the elements are written to the page, as the sprite clocks
are). Every one that plays among the Tokens carries `will-change: contents` while it plays (T-145). Two
switches price them: `tokenFx` and `matFx`.

**What each adds while it plays** (counted from the code and the tests; frame costs measured only as the groups
in the cost log):

| Effect | Trigger | Elements, time |
|---|---|---|
| 1 crisp hits | a worked Token, every strike | none new: the hit loop's keyframes are whole pixels, stepped |
| 2 strike chips | every strike of a worked Token | 3 one-pixel chips per worked Token while worked, one 240 ms animation each per strike, started on the shared `onDue` clock |
| 3 cycle blink | `CYCLE_COMPLETE` with a hero | 1 outline copy, 60 ms |
| 4 loot hop | a drop | the drop's box (14 held poses, 560 ms), its shadow, 2 trail copies |
| 5 crisp flight | a collection | canvas: 3 two-pixel squares and the item per flight, 4 pixels on landing for 150 ms; the Hall dip is one 120 ms transform, no React render |
| 6, 7 rule number, spark | `EFFECT_FIRED` with an amount, a neighbour | 1 number (900 ms), 1 pixel (360 ms) |
| 10 rare twinkle | `RARE_DROP` | 1 gold copy (120 ms), 1 star of 2 bars (360 ms) |
| 13 white hit, afterimages | a landed hit | 1 white copy (120 ms), 2 trail copies (300 ms) |
| 14 damage number | every landed hit | 1 number (420 ms) |
| 15 knockout | `COMBAT_RESOLVED` victory | 3 copies in a box (600 ms), 4 puff pixels (180 ms) |
| 17 transform flash | a Token becoming another | 1 outline copy, 180 ms |
| echo ring | `EFFECT_FIRED` | 4 outline copies, 180 ms |
| green heal | `COMBAT_HERO_ATE` | 1 copy of the hero's art holder, 120 ms |
| 18 Region settle | `BOARD_SWAPPED` | one animation on each Token's two boxes, at most ~1.6 s, once per travel |
| T-155 spawn hop | `TOKEN_SPAWNED` | as before (two boxes), 14 held poses (420 ms) instead of a 300 ms eased scale |
| T-154 pickup | a drag's start | one 80 ms transform on the ghost's picture holder |

**Measured** (scratch harnesses on the bench's own kit, not the bench; the cost log has the numbers): the tinted
copies' method; effect 5 before and after (a third more frames at 4× with flights in the air); the whole batch against its base on
S2 and cap128; the effects' switches; the pickups. **Reasoned**: each effect's split inside its group; the Region
settle (no scene travels); the T-155 hop (the same element count as before, no scene spawns much).

**The engine's work**: no effect draws `Math.random` (the flight's sparkles did; they are gone, and
`AnimationBatch.test.js` spies on it across the effects). The engine files the batch touches only add fields to
event payloads (`EFFECT_FIRED` carries `fromTokenId` and `amount`; the grant and status copies carry
`fromTokenId`) and publish one new event for the eye (`RARE_DROP`, `RareDrops.js`); no state, no roll and no
order of work changes. Confirm with `npm run bench -- --compare` (same work).

**Confirm in a bench window**: `npm run bench -- --compare`; `npm run bench:draw -- --compare`;
`npm run bench:draw -- --switches --cpu=4 --only=cap128` (the `tokenFx` and `matFx` rows); `npm run bench:drag
-- --board=cap128` on this branch and on its base, plain and `--cpu=4` (T-154); `npm run bench:crisp` (the
chips, copies and the knockout among the resting Tokens).

### Owner questions

1. **Which board must be smooth?**
   - **A (recommended)**: the realistic board at the base cap (128). The Starter
     Camp (155 on the mat with its 25 uncounted sites, Atlas D-1 B) and 256 are
     measured after every slice and reported. Today the Starter Camp costs the
     same as the 128 board.
   - B: the Starter Camp at the base cap must pass too.
   - C: every cap up to 256 must pass. At 4× the 256 board is at 25 % within
     16.7 ms today; it likely needs the canvas mat (T-071), a design change.
2. **The top cap, 256** (settled since: the cap is 128 and does not grow): at 4×
   it doubles the 128 board's frame cost, and the stack order runs out of ranks
   there (below).
   - **A (recommended)**: keep 256; brief 90 (Envelope) states how it runs on a
     slow laptop, with brief 60's numbers.
   - B: lower the top cap to what passes once P2 is done.
   - C: decide after P2.
3. **The cycle ring**, only if P2-1's composited sweep does not come out
   pixel-identical:
   - **A (recommended)**: the composited sweep anyway (same look, smoother cost),
     shown to you side by side first.
   - B: rings that step a whole pixel at a time, every ring on one clock.
   - C: leave the rings as they are.

### Wrong against the code (found in P1)

- "What each system costs" above (2026-10-07): `rings` was the bubbles then.
  Since U1 the Token bubbles are the `bubbles` switch (`MatToken.jsx:121`,
  `MatHero.jsx:168`); `rings` now hides only the Near ring (`MatBoard.jsx:428`),
  which draws only while hovering or dragging, so it costs nothing hands off.
- Brief 60 and NOW: "the torture board at 83 % of frames in budget" is the dev
  build at 1× against 6.06 ms on the owner's screen, not a 4× figure (at 4×: 0 %
  within 6.06 ms, 0.3–3.6 % within 16.7 ms).
- Brief 60 and NOW: "the Token cap counts everything on the mat". It leaves out
  the Hall and quest Tokens (`MatCap.js:29`) and counts the bin; with D-1 B the
  Starter Camp's 25 sites do not count either, so that mat holds 153 Tokens plus
  the Hall and quests at the base cap.
- `matLayers.js:98`, "under the cap every rank is dense": true at 128, not at
  256. The order has 226 ranks (`TOKEN_SPAN`, `:39`); 256 Tokens plus 8 flags
  overflow it, the resting Tokens past rank 208 share one z, and page order
  decides between them: flags (drawn after the Tokens) then cover every clamped
  Token whatever their place on the mat. Fixed by P2-7: every Token and flag has its own place.
- T-131: on the bench boards the beacons' targets are missing, so the per-frame
  cost is a whole-document `querySelector` per beacon, not a box read.
- `tailwind.css` (the charge floater, the loot bob): "on the compositor" means no
  JavaScript, but Chrome still restyles each running element every frame
  (~540 animation restyles a second on the 128 board).
- `bench/README.md`: S2 is "~108 Tokens"; the live drawing board holds 102 on the
  mat once settled (trees used up and refilled).
- The Perf HUD's "≤ 6.06" columns kept every 4× figure near 0 %; the 60 Hz line
  (`≤16.7 %`) is now beside it.

## Performance Envelope (2026-10-21)

Brief 90 E1: the game's limits, measured one thing at a time on the realistic board at the base
cap, for the design rules in the GDD §14 (E2). Branch `crunch/envelope` from `main` `f19a2e30`,
13:58–16:03 Vancouver time, the owner away, no other agent or bench running (an idle Vite dev
server stood in the main checkout throughout).

**How.** `npm run bench:draw` on the perf build, 1600 × 1000, the standard 20 s settle and 20 s
window, three windows per scene unless said (the median, with the range in brackets), on the
Envelope's scenes (`bench/README.md`, "The Performance Envelope's scenes"): `cap<N>`, `heroes<N>`,
`enemies<N>`, `fights<N>` (boards in `bench/scenarios/envelope.mjs`), `floor<N>`, `floorstill<N>`
and `notify<N>` (the 128 board with something done from a page timer). Each window samples what is
really on the mat every 500 ms (Tokens, enemies, fights going on, heroes, loot piles, stub rows,
banners); every number below is stated against what was there, not what was asked for. Raw JSON:
`bench/results/draw/` on the owner's PC (git-ignored).

**The slowdown.** Asked for 4×, Chrome delivered 4.1–5.2× today, and the bench's guard rejects a
window more than 25 % off. So the scenes were asked for 3.2× with the new `--slowdown-target=4`:
a window counts when the slowdown Chrome delivered, timed before and after it, is within 3–5×. It
delivered **3.0–4.9×, median about 3.8×**: a shade easier than 4×. The refinement run (below) asked
3.4× and got a median of 4.0×, and the same boards read **2–5 points lower** on the 16.7 ms line
there. "Smooth" below is judged on the windows as delivered, **not corrected**; the delivered
range is in every row, and where the verdict depends on it, both readings are given.

**Smooth** is brief 60's line ("Smooth, defined", above): at 4×, ≥ 95 % of frames' work within
16.7 ms, and a frame interval p99.9 ≤ 33.4 ms. ⚠️ The p99.9 interval moves in steps of the headless
frame clock (6.06 ms): near the line it reads 30.3 ms (five frames: passes) or 36.4 ms (six:
fails), so on a board at the edge it flips window to window; the ≤ 16.7 ms share is the steadier
line. Drags (the third test) were measured on the 128 board only (below).

### The limits at a glance

The reference is the 128 board (`cap128`: S2's mix at the cap, 8 heroes, 130 on the mat): at
~3.8× **92.6 %** of frames within 16.7 ms, p99.9 36.3 ms; at 4.0×, 87.7 %, 42.4 ms. **It is just
under smooth.** So every limit below is where that board, with one thing turned up, falls further;
and the only way found to reach the line on a busy mat is fewer heroes.

| What | Smooth at ~4× (≥ 95 %) | Near the 128 board (88–93 %) | Under it (< 88 %) | Cost of one more, frame work p50 at ~4× |
|---|---|---|---|---|
| Tokens on a Region (8 heroes) | ~100 at 3.8× (cap96 95.0 %); none at 4.0× (cap96 93.2 %) | 112–128 | 160 (87.3 %), 192 (84.6 %), 224 (77.8 %), 256 (61.9 %) | ~0.04 ms to 192; ~0.09 ms from 192 to 256 |
| Heroes (128 Tokens) | **4** (97.4 %) | 6–8 (92.3 %, 92.6 %) | 12 (79.0 %), 16 (72.8 %) | 0.6–0.9 ms (~20 Tokens' worth) |
| Enemies alive at once (128 board) | none measured: the board's own ~3–6 already sit at 92.6 % | ~3–6 | 8 (86.8 %, two windows), 13 (87.9 %), 24 (76.4 %), 68 (45.4 %) | 0.15–0.4 ms (~4–10 Tokens; the first ten the dearest), and engine time |
| Fights at once | none measured: 0–1 is the reference | 1 (89.4 %) | 2 (85.3 %), 4 (78.0 %), 7 (68.6 %) | 1–1.5 ms (~30 Tokens), with its enemy |
| Loot piles on the floor | none measured: 2–3 is the reference | 8 (88.9 %) | 18 (84.6 %), **38 = the shipped pile cap** (72.2 %), 78 (47.1 %) | 0.11–0.18 ms (~4 Tokens) |
| Notifications a minute | any rate: 60 → 1,200 a minute costs ~1 ms | ~5 stub rows | ~26 stub rows (80–86 % at any rate) | a stub row ~0.1 ms (~3 Tokens); the rate ~nothing |
| 24 h offline catch-up (target: under 30 s on the owner's PC) | 19.1 s (cap128) | | **38.3 s at 256 Tokens, 35.6 s with ~70 enemies**; 122 s for cap128 at 4× | the engine's tick: Tokens, and enemies as they wandered then (not re-measured since enemies stand still) |

The refinement run (asked 3.4×, delivered 3.7–4.9×, median 4.0×; `--only=cap96,cap112,cap128,heroes6`)
read every board lower: cap96 93.2 % (92.7–93.3), cap112 91.0 % (90.3–92.5), cap128 87.7 %
(86.5–89.8), 6 heroes on the 128 board 92.3 % (92.2–93.8); p99.9 36–42 ms. **At a true 4× no board
with 8 heroes measured smooth** (cap64, 66 on the mat, read 94.6 % at a median 4.04×); the Token
count moves it by a few points, the heroes by tens.

### Exchange rates

What one more of each costs in median frame work on the 128 board at ~4×, and in Tokens' worth
(a Token ≈ 0.04 ms):

| One more… | Frame work p50 | Tokens' worth | Where it is spent (measured: cost tables; reasoned: the rest) |
|---|---|---|---|
| Token | ~0.04 ms (0.09 ms past 192) | 1 | the mat's DOM, style and layers; the engine tick |
| loot pile on the floor | 0.11–0.18 ms | ~4 | **its hover animation**: with it stopped, 38 piles cost nothing measurable (measured, `floorstill40`) |
| stub row | ~0.1 ms | ~3 | the column's rows, redrawn on each change (at most 4 a second); 300 flows and 30 banners a minute over 4 items cost nothing measurable (measured, `notify300i4`) |
| enemy | 0.15–0.4 ms | ~4–10 | its frames on the mat, and (measured while enemies wandered) its walk and its pottering in the engine tick; enemies now stand still, not re-measured |
| hero | 0.6–0.9 ms | ~20 | work bubbles, sprite frames, the hero bar, the worked Token's strike chips, walking (cost table below) |
| fight | 1–1.5 ms | ~30 | **its bubbles** (the bubbles and health bars over the fighters): 5.2 of 15.7 ms with 7 fights; then the heroes' frames (1.8 ms); the blows' effects (`tokenFx`, `matFx`) inside the noise (measured, cost table below); includes its enemy |

### Tokens on a Region

S2's mix (placed share, spawners filled to the cap), 8 heroes, the shipped 11-step mat
(`cap<N>`, `cap128` and `cap256` as before). Three windows each.

| Board | On the mat | fps | Frame work p50 / p95 / p99 | ≤ 16.7 ms | Interval p99.9 | Delivered |
|---|---|---|---|---|---|---|
| S1 quiet (1 hero) | 7 | 164.6 | 2.1 / 4.9 / 7.1 ms | 99.9 % | 12.1 ms | 3.0–4.9× |
| cap64 | 66 | 136.3 | 5.7 / 16.9 / 24.4 ms | 94.6 % (92.4–96.3) | 30.4 ms (30.3–36.4) | 3.5–4.4× |
| cap96 | 98 | 135.5 | 5.5 / 16.7 / 23.6 ms | **95.0 %** (95.0–95.4) | **30.3 ms** (30.2–36.4) | 3.5–4.9× |
| **cap128** | 130 | 127.8 | 6.6 / 18.3 / 27.7 ms | 92.6 % (92.5–93.8) | 36.3 ms (30.4–36.3) | 3.4–4.1× |
| cap160 | 162 | 114.1 | 9.3 / 21.3 / 31.6 ms | 87.3 % (87.3–87.8) | 36.3 ms | 3.5–4.4× |
| cap192 | 194 | 108.5 | 9.4 / 22.8 / 31.4 ms | 84.6 % (80.9–84.8) | 36.4 ms | 3.2–3.9× |
| cap224 | 218 | 98.0 | 11.0 / 26.3 / 37.5 ms | 77.8 % (73.1–79.5) | 60.5 ms (48.5–66.7) | 3.5–4.3× |
| cap256 | 258 | 78.9 | 15.0 / 31.0 / 45.0 ms | 61.9 % (56.7–68.5) | 54.5 ms (54.5–66.7) | 3.5–4.5× |
| *at a median 4.0× (asked 3.4×):* cap96 | 98 | 129.4 | 6.1 / 18.1 / 27.5 ms | 93.2 % (92.7–93.3) | 36.4 ms (30.4–42.4) | 3.7–4.5× |
| *4.0×:* cap112 | 114 | 125.4 | 6.5 / 20.0 / 29.4 ms | 91.0 % (90.3–92.5) | 36.2 ms (30.3–36.4) | 3.9–4.9× |
| *4.0×:* cap128 | 130 | 117.2 | 8.0 / 21.5 / 32.1 ms | 87.7 % (86.5–89.8) | 42.4 ms (36.3–42.4) | 3.7–4.5× |

- ⚠️ The interval p99.9 moves in steps of the headless frame clock (6.06 ms): near the line it
  reads 30.3 ms (five frames, passes) or 36.4 ms (six, fails), so it flips window to window on a
  board at the edge. The ≤ 16.7 ms share is the steadier of the two lines.
- **Below ~100 Tokens the count hardly matters**: 66 and 98 Tokens cost the same (5.5–5.7 ms p50),
  and S1 with one hero is at 2.1 ms. The floor of a busy mat is its heroes (below).
- From 98 to 194 Tokens the median frame grows ~0.04 ms a Token at ~4× (~0.6 ms per 16 more
  Tokens) and the in-budget share drops ~1.5–2.5 points every 16; from 194 to 258 it doubles to ~0.09 ms
  a Token. The 256 board is every cell built and more Forests and Quarries, so (reasoned, not
  measured) more of its Tokens are spawned, pushed and arriving at once. The engine tick grows with it (p50 1.4 ms at 128, 2.4 ms at 258, p99
  4–5 → 10–13 ms at ~4×).
- Long animation frames (over 50 ms) appear from 160 Tokens up: one or two a 20 s window, 55–65 ms;
  at 256 one to three, up to 103 ms.

**Limit**: with 8 heroes the mat reaches the line at **~100 Tokens** only at a delivered ~3.8×
(cap96 95.0 %); at a true 4× nothing with 8 heroes does (cap96 93.2 %). The cap of 128 is
just under (92.6 % at ~3.8×, 87.7 % at 4.0×; the 1-in-1,000 frame six or seven refreshes). Every
16 more Tokens cost ~1.5–2.5 points up to 192 (84.6 %), then faster: 224 at 77.8 % (the board
fell short of its cap, 218), 256 at 61.9 % with a 1-in-1,000 frame of 55–67 ms.

### Heroes

`heroes<N>`: the 128 board with N heroes (planted as S2's, one pinned to a smelter, two by goblin
camps, the rest on producers, so all of them walk and work). The roster's top is 8 (`ROSTER_MAX`).

| Heroes | fps | Frame work p50 / p95 / p99 | ≤ 16.7 ms | Interval p99.9 | Delivered |
|---|---|---|---|---|---|
| 4 | 146.9 | 4.3 / 14.2 / 20.6 ms | **97.4 %** (97.1–98.2) | **24.3 ms** | 3.6–4.2× |
| 8 (cap128) | 127.8 | 6.6 / 18.3 / 27.7 ms | 92.6 % | 36.3 ms | 3.4–4.1× |
| 12 | 101.1 | 10.1 / 24.9 / 35.1 ms | 79.0 % (76.4–82.6) | 48.4 ms | 3.5–4.9× |
| 16 | 89.9 | 11.5 / 28.6 / 39.5 ms | 72.8 % (69.6–75.6) | 54.5 ms | 3.6–4.3× |

**A hero costs what 15–20 Tokens cost**: ~0.6–0.9 ms of median frame work each at ~4× (4 → 8 →
12 heroes: 4.3 → 6.6 → 10.1 ms), against ~0.04 ms a Token.

**Limit**: on the 128 board the mat is smooth with **4 heroes** and just under the line with the
roster's top of 8; past 8 it falls off fast (12: 79 %).

### Enemies at once

`enemies<N>`: the 128 board with Forests and Quarries, then producers, turned into war camps so the
goblins get the room under the cap; no hero stands by the new camps, so they wander (and the ones
that wander into a hero's flag fight). The sampled count is what was really there.

⚠️ **Enemies no longer wander.** These figures were taken while enemies pottered about their camps
on the tick. Now an enemy stands where it is and moves only to step to open space before a
crowded fight (`src/systems/board/EnemyMotion.js`, header and `tick`). The engine bench's profile
pass of the current baseline reads `EnemyMotion.tick` at 1.4–3.2 µs a tick in every scenario. The engine column
below, and the enemy figures in the catch-up and full-speed tables further down, are **not
re-measured** since; the drawing cost of a standing enemy is not measured either.

| Enemies on the mat (sampled) | On the mat | fps | Frame work p50 / p95 / p99 | ≤ 16.7 ms | Interval p99.9 | Engine tick p99 | Delivered |
|---|---|---|---|---|---|---|---|
| ~3–6 (cap128) | 130 | 127.8 | 6.6 / 18.3 / 27.7 ms | 92.6 % | 36.3 ms | 3.7–5.2 ms | 3.4–4.1× |
| 8 (two windows) | 128 | 112.6 | 10.1 / 22.2 / 32.9 ms | 86.8 % (84.5–89.2) | 42.5 ms | 7.8–14.8 ms | 3.4–4.2× |
| 13 | 123 | 112.9 | 9.8 / 22.3 / 36.2 ms | 87.9 % (77.3–88.1) | 42.4 ms | 10.9–11.6 ms | 3.5–4.4× |
| 24 | 114 | 95.3 | 11.9 / 28.4 / 49.0 ms | 76.4 % (75.5–76.6) | 72.7 ms (48.5–78.8) | 13.6–17.6 ms | 3.3–4.0× |
| 68 | 118 | 63.9 | 17.5 / 39.6 / 60.4 ms | 45.4 % (43.0–52.2) | 90.9 ms (66.6–109.2) | 17.4–22.7 ms | 3.5–4.6× |

**An enemy costs what 4–10 Tokens cost** (0.15–0.4 ms of median frame work each at ~4×; the first
ten above the board's own the dearest, though turning Forests into camps also changes what the
heroes walk to), and,
unlike a Token, it costs the **engine** too: the tick's p99 goes from ~4–5 ms to 11 ms with 13
enemies and 17–23 ms with 68 (they pottered about their camps on the tick then), and
long animation frames of 85–137 ms appear.

### Simultaneous fights

`fights<N>`: the 128 board with N producers turned into camps of one tough hostile brute that never
runs out (a kill costs one of 1000 uses; it is back after the 2 s pause and ambushes again), and N
of the 8 heroes beside them. The sampled count held steady (4 of 4; 7 of 8, one hero always
between brutes).

| Fights going on (sampled) | fps | Frame work p50 / p95 / p99 | ≤ 16.7 ms | Interval p99.9 | Delivered |
|---|---|---|---|---|---|
| ~0–1 (cap128) | 127.8 | 6.6 / 18.3 / 27.7 ms | 92.6 % | 36.3 ms | 3.4–4.1× |
| 1 | 117.8 | 8.9 / 20.9 / 29.6 ms | 89.4 % (86.3–92.3) | 36.3 ms (30.4–36.4) | 3.4–4.3× |
| 2 | 110.3 | 10.2 / 21.7 / 29.2 ms | 85.3 % (84.4–87.5) | 36.2 ms (30.4–36.3) | 3.2–4.8× |
| 4 | 97.6 | 12.6 / 23.1 / 32.4 ms | 78.0 % (77.6–82.9) | 36.3 ms (30.4–36.5) | 3.6–4.1× |
| 7 | 87.1 | 14.7 / 26.8 / 35.5 ms | 68.6 % (58.4–71.6) | 42.5 ms | 3.4–4.4× |

**A fight costs what 25–35 Tokens cost** (~1–1.5 ms of median frame work each at ~4×), and **most of
it is the fighters' bubbles**, not the blows' effects. Cost table on `fights8`
(`--switch-only=tokenFx,matFx,bubbles,heroAnim`, all on three times, noise 0.99 ms p50, delivered
3.3–4.5×): all on 79.1 fps, 15.7 ms p50, 60.2 % within 16.7 ms.

| Switch off | fps | Saved p50 | Saved p99 | ≤ 16.7 ms | Above noise |
|---|---|---|---|---|---|
| bubbles | 115.4 | **5.2 ms** | 9.5 ms | 88.3 % | yes |
| heroAnim | 90.5 | 1.8 ms | 4.7 ms | 71.2 % | yes |
| matFx (numbers, puffs, the knockout) | 81.9 | 0.4 ms | 3.7 ms | 64.6 % | no |
| tokenFx (white hit, afterimages, chips) | 77.0 | −0.4 ms | −0.7 ms | 55.1 % | no |

With the bubbles off, seven fights at once read 88.3 % within 16.7 ms: the 128 board's own level.

### Loot piles on the floor

`floor<N>`: auto-collect off (the shipped default, D-233) and the game's own pile cap
(`gameplay.maxItemStacks`, **40 shipped**) set to N; the floor is filled to it first and the board's
own drops keep it there, the oldest pile flying to the Bank. The realistic boards run with
auto-collect on, so they hold 2–3 piles.

| Piles (sampled) | fps | Frame work p50 / p95 / p99 | ≤ 16.7 ms | Interval p99.9 | Delivered |
|---|---|---|---|---|---|
| ~2–3 (cap128, auto-collect on) | 127.8 | 6.6 / 18.3 / 27.7 ms | 92.6 % | 36.3 ms | 3.4–4.1× |
| 8 | 117.3 | 8.4 / 20.8 / 29.1 ms | 88.9 % (86.9–89.8) | 36.3 ms (30.4–36.4) | 3.6–4.9× |
| 18 | 108.3 | 8.7 / 23.1 / 32.3 ms | 84.6 % (81.2–85.1) | 42.3 ms (36.4–42.5) | 3.6–4.0× |
| 38 (the shipped cap) | 88.5 | 10.9 / 27.1 / 37.2 ms | 72.2 % (69.3–75.7) | 48.4 ms | 3.4–4.3× |
| 78 | 63.2 | 17.4 / 34.9 / 46.7 ms | 47.1 % (44.7–48.9) | 60.5 ms | 3.7–4.1× |
| 158 | 30.9 | 34.9 / 55.1 / 71.2 ms | 11.7 % (8.9–12.7) | 84.9 ms | 3.5–4.5× |

**A pile on the floor costs what 3–4 Tokens cost** (~0.11–0.18 ms of median frame work each at
~4×, straight-line from 38 to 158 piles). **The cost is the piles' hover**: `floorstill40`, the
same 38 piles with their hover animation (`gi-sprite-hover`) stopped by a page style, read 123.6 fps,
7.3 ms p50, **91.7 %** (89.8–93.6; two windows, 3.4–3.9×), the 128 board's own level. ⚠️ The floor scenes also hold ~8–12 stub rows (each pile
the cap sweeps to the Bank is a distinct item) against the 128 board's ~5: about 0.5 ms of the
difference is the stubs (below).

### Notifications

`notify<N>`: N notifications a minute on top of the board's own (~30 item flows a minute), every
tenth a banner (the oldest dismissed when three show, as a player clicking) and the rest item flows
into the Bank over 24 items, so the stub column holds ~25–28 rows.

| Rate (measured) | Stub rows | fps | Frame work p50 / p95 / p99 | ≤ 16.7 ms | Interval p99.9 | Delivered |
|---|---|---|---|---|---|---|
| board's own, ~30 flows/min (cap128) | ~5 | 127.8 | 6.6 / 18.3 / 27.7 ms | 92.6 % | 36.3 ms | 3.4–4.1× |
| 84 flows + 6 banners/min | 25.7 | 110.0 | 8.9 / 22.0 / 34.3 ms | 85.5 % (85.0–85.8) | 42.4 ms | 3.0–4.8× |
| 306 flows + 30 banners/min | 27.9 | 103.3 | 9.9 / 23.8 / 36.5 ms | 81.6 % (81.1–84.5) | 48.5 ms | 3.6–4.0× |
| 1108 flows + 120 banners/min | 27.9 | 102.3 | 10.0 / 24.4 / 36.0 ms | 80.1 % (75.6–80.7) | 42.4 ms | 3.5–4.1× |
| 304 flows + 30 banners/min **over 4 items** (`notify300i4`, two windows) | 8.9 | 128.5 | 7.1 / 18.1 / 27.7 ms | 93.1 % (93.1–93.1) | 33.3 ms (30.3–36.3) | 3.3–4.1× |

**The rate hardly matters; the rows do.** Fourteen times the rate costs ~1 ms (the column hears at
most one change every 250 ms, `itemStubs.js` `EMIT_MS`); going from ~5 rows to ~26 costs ~2.5 ms.

### Where a hero's cost goes (cost table, 16 heroes on the 128 board)

`npm run bench:draw -- --only=heroes16 --switch-only=heroAnim,walkDraw,bubbles,speech,dock,tokenFx,matFx --cpu=3.2 --slowdown-target=4`:
all on three times (start, middle, end; spread 0.49 ms p50), each switch off once, delivered
3.3–4.8×. All on: 87.5 fps, 12.0 ms p50, 70.2 % within 16.7 ms.

| Switch off | fps | Saved p50 | Saved p99 | ≤ 16.7 ms | What it draws |
|---|---|---|---|---|---|
| bubbles | 106.2 | **3.4 ms** | 10.1 ms | 82.2 % | the work-cycle and HP bubbles over heroes and worked Tokens |
| heroAnim | 104.1 | **2.5 ms** | 3.2 ms | 82.6 % | the heroes' sprite frames |
| dock | 101.2 | 1.8 ms | 8.6 ms | 80.9 % | the hero bar (16 figures) |
| tokenFx | 101.4 | 1.5 ms | 9.0 ms | 80.5 % | effects on a Token's own art: the strike chips of every worked Token |
| walkDraw | 91.0 | 1.0 ms | −0.9 ms | 74.0 % | walking drawn between positions |
| matFx | 92.0 | 0.9 ms | 1.6 ms | 74.8 % | effects standing on the mat |
| speech | 83.2 | −1.7 ms | 0.3 ms | 65.8 % | speech bubbles (a slow window: 3.4–3.6× delivered; read as none) |

One window per switch, so each figure is ±0.5 ms; together they account for ~11 of the 12 ms. A
hero's cost is mostly what it puts on the mat while it works (its bubble, its frames, the chips on
the Token it works), then the hero bar. None of it is the Token count.

### Offline catch-up at 24 h

`node bench/catchup/page.mjs --hours=24 --modes=catchup --scene=<board> [--cpu=3.4]`: the game's own
catch-up (`CatchUp.run`: 1000 ms steps, the bus quiet, 50 ms slices with yields) for a full 24 h
in the perf build, after the 20 s settle.

| Board | CPU | Wall time for 24 h | Per step | Delivered |
|---|---|---|---|---|
| cap128 (130 on the mat) | 1× | **19.1 s, 19.2 s** | 0.22 ms | |
| cap128 | asked 3.4× | **122.4 s** | 1.42 ms | 4.0–4.1× |
| cap256 (257 on the mat) | 1× | **38.3 s** | 0.44 ms | |
| ~70 goblins on the 128 board (`enemies80`, 116 on the mat) | 1× | **35.6 s** | 0.41 ms | |

The target (concept_offline_progress.md: "a full 24 h catches up in under 30 seconds on the owner's
PC") holds on the 128 board with 36 % to spare, and **fails on the 256 stress board (38.3 s) and with ~70
enemies (35.6 s)**: the catch-up is the engine's tick, and the tick grows with Tokens and with
enemies as they wandered then (the enemy figure is not re-measured since enemies stand still). One run each. On a 4× slower machine the same catch-up takes
two minutes: 6.4 times the full-speed time, more than the 4× (the slices' yields and the bar's
frames are stretched too). The catch-up's 24 h cap (`CATCH_UP.CAP_MS`) bounds it. The engine bench's
S8 (one game-hour of the same catch-up on S2, headless) reads 1.94 s in the current baseline (`bench/baseline.json`).

### At full speed (the owner's PC, 1×)

One window each, perf build, no slowdown (`--cpu=1`); the headless frame clock is ~165 Hz, so the
owner's screen line is 6.06 ms:

| Board | fps | Frame work p50 / p95 / p99 | ≤ 6.06 ms | ≤ 16.7 ms | Interval p99.9 |
|---|---|---|---|---|---|
| cap128 | 161.5 | 1.7 / 4.6 / 9.7 ms | 97.2 % | 99.9 % | 24.2 ms |
| cap256 | 160.0 | 2.5 / 7.3 / 12.8 ms | 93.4 % | 99.8 % | 18.1 ms |
| 16 heroes on the 128 board | 163.1 | 2.4 / 5.2 / 8.9 ms | 96.9 % | 100 % | 12.3 ms |
| ~70 enemies | 150.0 | 3.0 / 11.4 / 17.2 ms | **86.1 %** | 98.6 % | 24.4 ms |
| 8 heroes fighting | 159.3 | 2.6 / 6.2 / 10.6 ms | 94.6 % | 99.9 % | 18.2 ms |
| 40 loot piles | 158.1 | 2.6 / 6.9 / 14.3 ms | 93.8 % | 99.5 % | 24.3 ms |
| 300 notifications a minute, ~28 rows | 163.7 | 2.0 / 4.6 / 9.1 ms | 97.4 % | 100 % | 12.2 ms |

At full speed every board stays near the screen's ceiling; none reaches the certification's 99 %
within 6.06 ms in a single window today (brief 60 read cap128 at 99.5 % on 2026-10-09; one window is
not enough to call that a change). The enemies are the one thing that bites even here: ~70 goblins
wandering (as they did then; not re-measured) put 14 % of frames over 6.06 ms and the engine tick's p99 at 6.3 ms.

### Drags (smooth's third test), the 128 board at ~4×

`npm run bench:drag -- --board=cap128 --cpu=3.4 --no-overlays --n=10` (delivered 3.3–4.1× on the
measured kinds): every drag landed (hero bar → mat, flag → mat, Token → mat, 10 of 10 each), but
**the median drag's longest frame was 55–61 ms at pickup and 73–109 ms at drop** (the line is
33.4 ms); carrying, 30–42 ms. Every drag had frames over 16.7 ms in each phase. The Shop kind was
skipped (the cap is full, by design) and so was the Bank kind ("no equippable item tile visible":
a bench issue on this board). At ~4× the 128 board **fails smooth's drag test by about twice**,
before anything is turned up.

### What it says about the canvas mat (T-071)

A canvas mat draws Tokens into one picture instead of one page element each (R6, CR3-355; the
hybrid keeps everything interactive as elements). What it can save is the Tokens' own share of the
frame, and on the realistic mat that share is small: from 98 to 194 Tokens the median frame grows
3.9 ms at ~4× (~0.04 ms a Token), from 194 to 258 another 5.6 ms. So at the cap a canvas mat
would save at most the ~1 ms between cap96 and cap128 (an upper bound: drawing a canvas is not free),
which does not reach the line while 8 heroes cost ~5 ms and one fight, eight loot piles or twenty
stub rows each cost 2 ms. It would matter for the 256 stress board (62 %), or for S3.
Recommendation in the report to the director.

### What was not measured today

- **Drags on the bigger boards**, and the Shop and Bank drags: see "Drags" above; only cap128's
  three mat kinds were measured, 10 drags each.
- **The Starter Camp** (`camp128`): its premise (25 endgame sites that do not count) no longer
  matches the code or the GDD (landmarks count toward the cap); as a number it is a 153-Token board,
  between cap128 and cap160 above.
- **S3** (the torture board, 310): not re-run; brief 60 had it at 0.3–3.6 % within 16.7 ms at 4×.
- **Combinations**: each limit was measured with everything else at the 128 board. The exchange
  rates add up roughly on these boards (the heroes' switches sum to their cost), but a mat with, say,
  4 fights and 40 piles at once was not measured.
- Each envelope scene's frame work was measured on the bench's fixture Tokens (`bench_*`,
  `fixture_*`); shipped Tokens with their own art, statuses or rules were not.

The branch changes only bench code and the dev/perf harness (the stress boards' names, three more
modules in `__perf.game`): `npm run bench -- --compare` on it, 15:58, **same work as the baseline**
in every scenario, no timing regression (exit 0).

## The loot, bubble and stub pass (T-197, T-198, T-202, 2026-11-02)

The Envelope priced what costs; this pass found why. Three causes, none of them the thing's own
drawing, all look-preserving to remove. **Numbers here are an engineer's probe, not the bench**: the
perf build, 1600 × 1000, headless Chrome through `bench/browser`, other agents on the machine for part
of it, two windows of 15 s each way (A B B A), asked 3.2× and delivered 3.3–4.6×. The director's bench
is the table after it.

| Scene, ~4× | Within 16.7 ms, `main` | The branch | Frame work p50, `main` | The branch |
|---|---|---|---|---|
| `floor40` (39 piles) | 70.9, 48.6 % | **91.7, 89.6 %** | 12.6, 16.9 ms | 7.6, 7.8 ms |
| `notify300` (28 rows, all New) | 77.4, 67.7 % | **92.7, 84.5 %** | 11.1, 12.8 ms | 7.4, 9.4 ms |
| `cap128` | 86.9, 87.8 % | **94.1, 90.4 %** | 8.0, 8.3 ms | 6.1, 6.8 ms |
| `heroes16` | 64.1, 58.2 % | 67.9, 69.3 % | 13.8, 15.1 ms | 11.6, 12.4 ms |
| `fights8` (5 fights) | 88.4, 78.1 % | 89.6, 80.9 % | 8.3, 10.1 ms | 7.5, 9.4 ms |

**The bench** (director, 2026-11-03 01:00, quiet machine; `bench:draw --cpu=3.2 --slowdown-target=4 --ab`, medians of A B B A, the branch f29e6825 against `main` cb8b051a; engine work the same on every scenario; `bench:crisp` fails on spawn only, where `main` fails on six cases, a known failure):

| Scene, 3.2× | fps, `main` | The branch | Frame work p50, `main` | The branch | p99, `main` | The branch |
|---|---|---|---|---|---|---|
| `floor40` | 97.8 | **143.9** | 11.10 ms | **5.55 ms** | 33.45 ms | 23.36 ms |
| `floor8` | 119.8 | 141.9 | 8.11 ms | 5.76 ms | 29.21 ms | 24.16 ms |
| `notify300` | 117.3 | 133.0 | 8.46 ms | 6.71 ms | 33.21 ms | 26.95 ms |
| `cap128` (S2 mix at the cap) | 138.4 | 147.2 | 6.15 ms | 4.81 ms | 25.41 ms | 22.40 ms |
| `heroes16` | 101.6 | 116.7 | 10.40 ms | 8.41 ms | 36.65 ms | 31.41 ms |
| `S2` | 153.4 | 156.9 | 3.50 ms | 2.71 ms | 19.00 ms | 18.20 ms |

Forty piles now cost what eight do: the pile count has stopped mattering to a frame.

**1. A composited animation is layers for everything after it (the piles).** `floor40` held 129 layers
on `main`: 39 animated pile pictures, then 62 more for what is drawn after them (`Overlap`: the next
pile's button, each quantity badge), against 31 with the hover stopped. The bob is now written on the
sprite clock (`lootBob.js`), and reads the level the Envelope read with the hover stopped (91.7 %).

**2. A finished animation with a fill keeps its layer (the stubs).** On `notify300`,
`document.getAnimations()` read 27 `ui-shine-sweep` in state `finished`, and the census 27 `::before`
layers reasons `ActiveTransformAnimation`: 46 layers against 15 with no forwards fill. Bench boards find
everything for the first time, so all their stubs are New; a player's are New only until hovered.
What a row still costs, at 1× on a quiet moment, three windows each: the column of 26 rows 1.71–1.91 ms
p50, with no column 1.41–1.50 ms. **Rendering only the visible rows would not help**: culling the
off-screen ones with `content-visibility: auto` from a page style read the same or worse at ~4× (84.2,
84.6 % against 85.6, 91.8 %), and dropping each row's shadow transform read the same at 1×.

**3. A running main-thread animation is a style pass in every frame (a hero at work).** On `cap128`,
`getAnimations()` read 6 running hit loops (1000 ms, endless) and 5 chips on average, all kept on the main
thread, and `UpdateLayoutTree` ran in every frame, 23 elements a pass. Written on the clock: 9 elements a
pass, style 110 → 75 ms a second at 1×. Passes still run in nearly every frame on this board: the goblins'
glides (`walkDraw`) are the next thing holding them there. With those, the loops and the chips all off,
the main thread was about half as busy (226 against ~480 ms a second at 1×, one window).

**What makes a frame dear.** A plain page of 400 boxes, one box written a frame, traced at 1×
(`Layerize`, ms a second, at ~168 frames a second): nothing written 0.5; a transform 214; `translate` 259;
`top` 250; `width` 295; `clip-path` 318; a colour 54 (at 83 frames a second). Any repaint takes
Chrome's slow path, and it grows with what is on the page, so the number of frames with work matters as
well as what each does. Grouping every sprite's step onto one 125 ms beat (hero phases in whole
frames, enemies on the grid) read **no change** on `cap128`: other things keep those frames busy
there, so it was not built.

**The hero bubbles of T-198's title have moved on.** The Envelope's 3.4 of 12.0 ms (16 heroes) and 5.2 of
15.7 ms (7 fights) were the old work rings and framed HP bubbles; the work plate (T-239) and the fight
plate and bars (C6b) replaced them. Today's cost table, one window a switch at ~4× on the branch, all on
at the start and the end (`heroes16` 11.3, 10.8 ms p50; `fights8` 8.4, 7.9 ms): `bubbles` off saves 0.5
and 0–0.4 ms; `workPlate` off 1.5 and 0.6; `dock` off 1.8 and 1.7 (at 1× on `fights8`, three windows
each way, none of it above the noise); `walkDraw` off 1.8 and 3.0; `heroAnim` off 0.5 and 0.8.

**T-287's safe parts** (director, 2026-11-03 16:40; `bench:draw --only=enemies80 --cpu=3.2 --slowdown-target=4 --ab`, A B B A, a8245248 against 02167383, engine work the same): one clean pair, 48.6 fps and 19.10 ms after, 48.3 fps and 18.61 ms before; the other pair is throttle drift (4.4–5× delivered on the after side, 3.6–4.1× on the before side), so its median of 36.3 and 39.6 fps says nothing. The census's gain is the count, about 2,830 Token visits a tick to 0 for that question, too small to show in a frame on this board. The loot flight alone against the census alone: 36.4 fps both ways.

## The frame-cost check (2026-12-05)

The director's draw bench of 4 Dec read the typical frame's work up 20 to 50 % on every scene against
the baseline of 27 Nov (129fc418c), with the engine doing the same work. An engineer's night on a quiet
PC (no other agents, the owner asleep): the baseline's commit built in its own worktree and served
beside the eye branch (dd9161f70), `bench:draw --ab`, A B B A, Chrome 158.0.8127.108, 1600 × 1000.

**The rise in the typical frame is drift, not code.** Frame work p50, ms, medians of A B B A:

| Scene | 1×: baseline (27 Nov) | 1×: control tonight | 1×: eye branch | 4×: baseline | 4×: control | 4×: eye branch |
|---|---|---|---|---|---|---|
| S1 quiet | 0.30 | 0.41 | 0.30 | 0.70 | 1.01 | 1.00 |
| S2 realistic | 0.80 | 1.01 | 1.06 | 3.41 | 4.41 | 4.11 |
| S3 torture | 1.10 | 1.41 | 1.25 | 5.40 | 6.00 | 7.46 |
| S2 + Bank | 0.81 | 1.16 | 1.31 | 3.30 | 4.00 | 4.90 |
| S2 + Shop | 0.90 | 1.10 | 1.25 | 3.71 | 4.11 | 4.65 |
| S2 + notifications | 0.81 | 1.10 | 1.10 | 3.51 | 4.75 | 4.81 |
| S2 + loot | 1.41 | 1.85 | 1.76 | 6.40 | 7.51 | 7.96 |
| S2 + hero sheet | 0.91 | 1.30 | 1.20 | 3.20 | 4.86 | 4.56 |

The baseline's own commit reads as high tonight as the eye branch: Chrome has updated twice since the
baseline (158.0.8127.37 then, .89 on 4 Dec, .108 tonight). At 1× every scene is level with the
control; at 4× S3 and the Bank read higher on the eye branch in this run (the next run read S3 at 4×
7.55 fixed against 8.10 unfixed), which stays unproven. A draw baseline taken tonight would compare
like with like again; that is the director's call.

**The real regression was the engine tick inside the page.** The Perf HUD's tick p99 was two to three
times the control's on every S2-based scene and S3, in every window, at both rates (1× S2 3.6 against
1.7 ms, S3 6.3 against 2.5; 4× S3 30 against 10), the p50 the same. `bench:profile` named it: layout
forced inside the game's timer task, 1.21 ms a second on S2 and 2.47 on S3, none on the control, and a
CPU profile's slow ticks ran `fightWatch` → `fightFloats.playFloat` → `placeSplashLines` →
`getBoundingClientRect` (2.45 ms of one 3.65 ms tick at 1× on S2). Each fight splash measured its own
lines in the tick that played it, so every hit laid the whole page out on top of the frame's own
layout; it came with the splashes set on whole screen pixels by measure (b313c3d9e, 3 Dec).

**The fix** (d59c7ddad): the splashes a tick plays are measured in the next frame, all together, every
line read before any block is sized (`placeSplashBatch`); their drops go on the layer in the tick,
hidden, and start in that frame, which is the frame that first draws the splash (an animation made in a
task and one made in the next frame's callbacks start at the same time: 20 of 20 in Chrome). The same
night, A = the fix, B = dd9161f70, A B B A, the Perf HUD's tick p99 per window, ms:

| Scene | 1×: fix | 1×: before | 4×: fix | 4×: before |
|---|---|---|---|---|
| S2 realistic | 2.4, 1.7 | 3.7, 4.7 | 9.1, 8.6 | 19.2, 18.7 |
| S3 torture | 2.4, 2.4 | 7.0, 5.7 | 13.3, 13.8 | 39.5, 33.8 |
| `fights8` (8 fights on the 128 board) | 2.7, 1.7 | 7.3, 12.7 | 8.1, 6.9 | 34.8, 36.4 |

The control's was 1.6, 1.8 (S2) and 2.7, 2.3 (S3) at 1×, 7.5, 9.8 and 10.5, 10.0 at 4×: back to its
level. Frame work p99 (medians): `fights8` 5.96 against 7.41 ms at 1×, 25.7 against 34.5 at 4×; S3
9.41 against 11.85 at 1×, 64.0 against 72.8 at 4×; S2 level. Frame work p50 level everywhere (within
±0.5 ms at 4×, both ways). One profile window each, S3 at 1×: layout 24.3 → 20.7 ms a second, 39.2 →
29.3 layouts a second. The read itself still costs a layout in the frame's callbacks (1.2 ms a second
on S2, 1.6 on S3): it now lands where the frame lays out anyway.

**The engine bench** (`npm run bench -- --only=S1,S3`, five runs a side, A B B A, then `--only=S3
--cpu-prof`, A B B A): the same work exactly (every fingerprint, 8.9 events a tick). S1 level (p99 0.108,
0.129 against 0.130, 0.104 ms). S3 p99 2.36, 2.22, 2.41, 2.30 against the control's 2.01, 2.17, 2.16,
2.16 ms (about 8 % up, under the 20 % gate), p50 1–3 % up, `board_runner` 0.919, 0.901 against 0.886,
0.882 ms a tick. The control itself reads 2.0–2.2 against the baseline's 1.84: most of the rise is the
machine. The 3 % the profile finds is spread thin over the new features' checks (the spawners' counts and
alerts, timed changes, the tile modifiers' hero contributions, the auto picks at 0.005 ms a tick), none
above 0.01 ms a tick: nothing to fix there. `npm run bench -- --compare` back to back, the branch with the
fix and then the control with the same `baseline.json`, p99 against the baseline: S2 1.22 and 1.07, S3
1.26 and 1.08, S5 1.25 and 1.13, S6 1.28 and 1.14, S7 1.26 and 1.28, S1 1.85 and 1.28 (0.146 and 0.101
ms); p50 within 1.09 on both. The branch's p99 is 10 to 17 % over the control's on the busy scenarios
and the gate's 20 % is crossed only together with the machine's own 7 to 14 %; the work is the same.

**Still open then.** S2's style passes restyled about 18 % more elements a second than the control's
(1,364 against 1,152 at 1×, one window each); the two-axis walker glide was the first suspect. Not the
glide, and within one window's spread: see "S2's restyled elements" below.


### Job areas worked out group by group (same night, 6548383cb)

**What it cost.** While any job area grew or shrank (a job starting or ending: 250 ms, a step most
frames), and whenever an area moved or resized, the whole merged shape of every area was worked
out again (`fadeBands`: twelve erosions of every row) and each of the four tone layers' seven band
paths was set again whole: 28 path strings of about 20 KB each on S2. Chrome parses a path's `d`
whole on every set, and the graphics process draws a changed path from scratch. On S3 at 1×, of the
main thread's 340 ms a second, `taskRing.js` took 17 to 19, `setAttribute` 11 to 13 and React's
commit about 13; the graphics process's main thread was busy 550 ms a second.

**The change.** The areas split into groups no two of which share or touch a cell (`ringGroups`,
judged by the rings' boxes; a cell's band hangs only on its four neighbours, so a group's bands
worked out alone are the merged shape's, rectangle for rectangle). Each group's band strings are
kept (`createTaskShapes`) and worked out again only when one of its rings changes; the strings are
joined end to end into one path a band, as before. Tests: the joined rectangles equal the merged
shape's band by band, for two areas swept through every spacing round touching and for 300 random
boards; no two groups touch; a group whose rings did not change hands back the same strings; on the
mat, one path a band tones exactly the merged shape while an area grows beside another. Neutered
(groups split one cell too eagerly, never grouped, always one group, or only the first group drawn):
each fails.

**Pixels.** One path a band of the same rectangles in another order draws the same pixels: 32 pages
(8 random boards with a pair one art pixel apart, at fits 0.68, 0.74, 0.85 and 1, art scale 2, the
four blended layers over a patterned ground) screenshot in Chrome 158 on the real GPU, the old
paths against the joined ones, every one byte for byte the same.

**Numbers, same night against 048652104** (`bench:draw --ab`, A B B A, medians; frame work, ms):

| | S2 1×: p50, p99 | S3 1×: p50, p99 | S2 4×: p50, p99 | S3 4×: p50, p99 |
|---|---|---|---|---|
| job areas by group | 1.06, 7.80 | 1.40, 10.00 | 4.46, 35.1 | 6.50, 43.9 |
| before | 1.10, 8.91 | 1.40, 10.20 | 4.60, 43.1 | 6.65, 56.7 |

fps level (S2 150 against 152 at 1×, S3 154 against 154). `bench:profile`, S3 at 1×, A B B A, ms a
second: main thread busy 327, 318 against 341, 344; script 72, 65 against 93, 93; `taskRing.js`
0.9, 1.6 against 17.8, 19.0; React 5, 10 against 13, 17. `setAttribute` (11 to 13) and the graphics
process (547 to 572) unchanged: every band is still set whole while an area moves.

**An owner option: one path a group (4be50ff23, reverted by 6548383cb).** Drawing each group in
paths of its own means a growing area sets and redraws only its own small paths, the others none.
Same night against 048652104: no frames dropped at 1× (S2 164 fps against 152, S3 164 against 154;
frame work p99 5.96 against 8.71 and 9.30 against 10.76, p50 level), at 4× S2 p99 26.5 against
48.0, S3 42.4 against 57.9 (S3's p50 read 8.26 and 7.25 against 6.60 and 6.75 in two runs, inside
the throttle's spread); S3 1× profile: script 63, 61 against 95, 90 ms a second, the graphics
process's main thread 362, 304 against 553, 551. But Chrome draws a band's edge a pixel differently
when its rectangles come in a smaller path: in 6 of 32 pages above, 3 to 7 screen pixels differ by
up to 23 levels in 255 (inside one small area, at fits 0.68 to 0.85; none at fit 1). Not visible as
such, but not the same pixels, so it is not built. A middle way was measured and dropped: groups at
rest joined in one path a band, moving groups alone (05441bcc7, reverted by a2c682f64): an area that
moves or resizes without growing re-sets the joined paths, and it dropped frames again (157.6 fps
against 164.2 for one path a group, S2 1×).

**Built with the muted look (feat/job-area-muted).** Once the owner's new look for the areas (the
two-layer muted tone, a shorter fade) changed their pixels anyway, the pixel-for-pixel
reason was gone: the areas are now drawn one path a group (`TaskRings.jsx` `GroupPaths`), so a
growing area sets only its own paths. Not benched on this branch yet.

### Forced layouts left as they are (same night)

All of them together are small: on S3 at 1× (6548383cb) Chrome was made to work out style and layout
early for 4.3 ms a second of the main thread's 320, on S2 2.7. By where it was asked for (ms a second,
S3 then S2):

- **The fight splashes' measuring** (`splashPlace.placeSplashBatch` in the frame clock): 1.6, 1.2.
  Upper bound measured on fights8 at 1× (A B B A, the reads replaced by fixed sizes, an experiment
  only): forced style and layout 6.3 and 5.8 ms a second fell to 0, but layout fell only 24.1, 23.6 to
  21.5, 21.6 and style 36.5, 34.8 to 35.0, 34.4: the frame works most of it out anyway, a few
  milliseconds earlier. Main thread busy 242, 220 against 225, 228: inside the noise. A cache of sizes
  by text, style and fit would win those 2 to 3 ms a second on the busiest fight board, but it must
  follow the fonts loading, the font setting, the root font size, `--fx-scale`, the device pixel ratio
  and the glyph pictures, or a splash lands a pixel off. Not built.
- **React's commits** (the scheduler's task and the commit's microtasks): 2.1, 1.0. Mostly the item
  stub column: its glide reads every stub's place on each render (`useStubGlide`, first-last-invert-play
  needs that read) and `measure` reads the column's height. No case where the read can go without
  changing how the stubs move. Not built.
- **The loot flights' landing spots** (`ParticleOverlay` loop: `stubLanding.placeFlights`,
  `_readNotice`): 0.6, 0.5. Keeping the spots between frames could land a flight on a stub that has
  moved. Not built.

### S2's restyled elements (same night)

`bench:profile` S2 at 1×, A B B A, A = 1646ad0f3^ (one transition a box, jumping on the longer axis),
B = 1646ad0f3 (the two-axis walker glide), elements restyled a second: A 1,150 and 1,481, B 1,467 and
1,308; style passes 151, 132 against 131, 142; style 29.2, 28.9 against 28.7, 27.7 ms a second. No
difference between the two: the spread from one 6-second window to the next (1,150 to 1,481) is wider
than the 18 % first seen. It follows what the window holds: the two windows with about twice the job
area work (`taskRing.js` 9.8 and 10.0 ms a second, against 5.4 and 4.7) restyled 1,467 and 1,481.
Nothing to fix; a restyle count from S2 needs several windows each side before it means anything.
